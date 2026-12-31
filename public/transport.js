import { toB64 } from './crypto.js';
import { API_ORIGIN } from './runtime-config.js?v=2.0.20261231';
// Pages runs a synthetic same-browser exercise. Real cross-context retrieval
// requires the separate Node server. No clinical data or remote upload.
export const remoteMode = typeof location !== 'undefined' && location.hostname.endsWith('.github.io') && /^https:\/\/[^/]+$/.test(API_ORIGIN) && new URL(location.href).searchParams.get('demo') !== 'browser';
export const browserDemo = () => (location.hostname.endsWith('.github.io') && !remoteMode) || new URL(location.href).searchParams.get('demo') === 'browser';
export const demoMode = typeof location !== 'undefined' && browserDemo();
const prefix = 'patientshare-studio-v2:';
const valid = /^[A-Za-z0-9_-]+$/;
const hash = async x => toB64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
const response = (status, body) => new Response(JSON.stringify(body), {status, headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function createBrowserTransport(storage, {now=Date.now, lock=async fn=>fn()}={}) {
  const key=id=>prefix+id;
  const event=(item, kind)=>{if(item.events.length<100)item.events.push({kind,at:new Date(now()).toISOString()});};
  const state=item=>item.revoked?'revoked':now()>=item.expiresAt?'expired':'active';
  const unavailable=()=>response(404,{error:'Link unavailable in this browser'});
  const load=id=>{try{return JSON.parse(storage.getItem(key(id))||'null');}catch{return null}};
  const save=item=>storage.setItem(key(item.id),JSON.stringify(item));
  function expire(item){if(state(item)==='expired'&&item.payload){item.payload=null;event(item,'expired');save(item);}}
  function prune(){
    for(let i=storage.length-1;i>=0;i--){
      const k=storage.key(i);
      if(!k?.startsWith(prefix))continue;
      const item=load(k.slice(prefix.length));if(!item)continue;
      expire(item);if(now()>=item.expiresAt+3600000)storage.removeItem(k);
    }
  }
  return async (path,opts={}) => {
    try {
      return await lock(async ()=>{
        prune();
        const method=opts.method||'GET';
        if(path==='/api/shares' && method==='POST'){
          let data;try{data=JSON.parse(opts.body)}catch{return response(400,{error:'Invalid request'});}
          const validField=(x,len)=>typeof x==='string'&&x.length===len&&valid.test(x);
          if(!data||!validField(data.ownerToken,43)||!validField(data.salt,22)||!validField(data.iv,16)||
            typeof data.ciphertext!=='string'||data.ciphertext.length<24||data.ciphertext.length>50000||!valid.test(data.ciphertext)||![5,15,30].includes(data.ttlMinutes))
            return response(400,{error:'Invalid encrypted envelope'});
          let count=0;for(let i=0;i<storage.length;i++)if(storage.key(i)?.startsWith(prefix)) count++;
          if(count>=50)return response(503,{error:'Demo capacity reached. Try again after earlier links expire.'});
          const id=toB64(crypto.getRandomValues(new Uint8Array(18)));
          const item={id,ownerHash:await hash(data.ownerToken),payload:{ciphertext:data.ciphertext,iv:data.iv,salt:data.salt},createdAt:now(),expiresAt:now()+data.ttlMinutes*60000,revoked:false,events:[]};
          event(item,'created');save(item);return response(201,{id,createdAt:item.createdAt,expiresAt:item.expiresAt});
        }
        const m=path.match(/^\/api\/shares\/([A-Za-z0-9_-]{24})(?:\/(owner|revoke|state))?$/);
        if(!m)return unavailable();
        const item=load(m[1]);if(!item)return unavailable();
        expire(item);const status=state(item);
        if(m[2]==='owner'||m[2]==='revoke'){
          const owner=(opts.headers?.Authorization||opts.headers?.authorization||'').replace(/^Bearer /,'');
          if(!valid.test(owner)||owner.length!==43||await hash(owner)!==item.ownerHash)return unavailable();
          if(m[2]==='owner'&&method==='GET')return response(200,{state:status,createdAt:item.createdAt,expiresAt:item.expiresAt,events:item.events});
          if(m[2]==='revoke'&&method==='POST'){
            if(status==='active'){item.revoked=true;item.payload=null;event(item,'revoked');save(item);}
            return response(200,{state:state(item),expiresAt:item.expiresAt,events:item.events});
          }
          return response(405,{error:'Method not allowed'});
        }
        if(method!=='GET')return response(405,{error:'Method not allowed'});
        if(status!=='active'){if(!m[2]){event(item,'access_blocked');save(item)}return response(410,{state:status,error:'This link is no longer available'});}
        if(m[2]==='state')return response(200,{state:status,expiresAt:item.expiresAt});
        event(item,'ciphertext_retrieved');save(item);
        return response(200,{...item.payload,expiresAt:item.expiresAt});
      });
    }catch{return response(503,{error:'Browser storage is unavailable. Enable storage for this synthetic demo.'});}
  };
}
let transport;
export async function exchangeFetch(path,opts={}){
  if(remoteMode)return fetch(API_ORIGIN+path,{...opts,mode:'cors',credentials:'omit',cache:'no-store'});
  if(!demoMode)return fetch(path,opts);
  if(!transport){
    try{transport=createBrowserTransport(localStorage,{lock:fn=>navigator.locks?navigator.locks.request(prefix+'lock',fn):fn()});}
    catch{return response(503,{error:'Browser storage unavailable'});}
  }
  return transport(path,opts);
}
