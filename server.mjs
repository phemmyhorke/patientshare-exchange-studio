import http from 'node:http';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const publicDir=resolve(dirname(fileURLToPath(import.meta.url)),'public');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.json':'application/json; charset=utf-8'};
const b64=/^[A-Za-z0-9_-]+$/; const digest=x=>createHash('sha256').update(x).digest();
function safeHashEqual(x,token){return typeof token==='string'&&token.length===43&&b64.test(token)&&timingSafeEqual(x,digest(token));}
export function createShareServer({now=Date.now,maxShares=100,allowedOrigin=null}={}){
 if(allowedOrigin!==null&&allowedOrigin!=='https://phemmyhorke.github.io')throw Error('Hosted demo requires the specific approved Pages origin');
 const hosted=allowedOrigin!==null;

 const shares=new Map(); const rate=new Map();
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
 const json=(res,status,obj)=>{res.writeHead(status,{...headers,...(hosted?{Vary:'Origin','Access-Control-Allow-Origin':allowedOrigin}:{}),'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));};
 const event=(item,kind)=>{if(item.events.length<100)item.events.push({kind,at:new Date(now()).toISOString()});};
 const state=item=>item.revoked?'revoked':now()>=item.expiresAt?'expired':'active';
 const expire=item=>{if(state(item)==='expired'&&item.payload){item.payload=null;event(item,'expired');}};
 function prune(){for(const [id,item] of shares){expire(item);if(now()>=item.expiresAt+3600000)shares.delete(id);}}
 async function body(req){let n=0,parts=[];for await(const buf of req){n+=buf.length;if(n>65536)throw Error('size');parts.push(buf);}try{return JSON.parse(Buffer.concat(parts).toString());}catch{throw Error('json');}}
 return http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://localhost');const pathname=u.pathname;
   if(hosted&&pathname==='/healthz'&&req.method==='GET'){res.writeHead(200,{...headers,'Content-Type':'application/json'});return res.end(JSON.stringify({status:'ok',synthetic:true,transport:'node-server'}));}
   if(hosted&&pathname.startsWith('/api/')){
    if(req.headers.origin!==allowedOrigin){res.writeHead(403,{...headers,Vary:'Origin','Content-Type':'application/json'});return res.end(JSON.stringify({error:'Origin not allowed'}));}
    if(req.method==='OPTIONS'){res.writeHead(204,{...headers,Vary:'Origin','Access-Control-Allow-Origin':allowedOrigin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'300'});return res.end();}
   }

   if(pathname.startsWith('/api/')){
    prune();
    // Deliberately loopback-only by default; defend against cross-origin browser writes.
    const address=req.socket.remoteAddress||'';
    const tick=Math.floor(now()/60000);
    const prior=rate.get(address);
    const count=prior?.tick===tick?prior.count+1:1;
    rate.set(address,{tick,count});if(rate.size>200){for(const [k,v] of rate)if(v.tick<tick)rate.delete(k);}
    if(count>180)return json(res,429,{error:'Too many attempts'});
    if(!hosted&&(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host&&req.headers.origin!=='https://'+req.headers.host)))return json(res,403,{error:'Cross-origin request rejected'});
    if(pathname==='/api/shares'&&req.method==='POST'){
     if(shares.size>=maxShares)return json(res,503,{error:'Demo capacity reached'});
     let data;try{data=await body(req);}catch{return json(res,400,{error:'Invalid request'});}
     const keys=Object.keys(data||{}).sort().join(',');
     if(keys!=='ciphertext,iv,ownerToken,salt,ttlMinutes'||![5,15,30].includes(data.ttlMinutes)||typeof data.ownerToken!=='string'||data.ownerToken.length!==43||!b64.test(data.ownerToken)||typeof data.salt!=='string'||data.salt.length!==22||!b64.test(data.salt)||typeof data.iv!=='string'||data.iv.length!==16||!b64.test(data.iv)||typeof data.ciphertext!=='string'||data.ciphertext.length<24||data.ciphertext.length>50000||!b64.test(data.ciphertext))return json(res,400,{error:'Invalid encrypted envelope'});
     const id=randomBytes(18).toString('base64url'); const item={id,ownerHash:digest(data.ownerToken),payload:{ciphertext:data.ciphertext,iv:data.iv,salt:data.salt},createdAt:now(),expiresAt:now()+data.ttlMinutes*60000,revoked:false,events:[]};event(item,'created');shares.set(id,item);
     return json(res,201,{id,createdAt:item.createdAt,expiresAt:item.expiresAt});
    }
    const m=pathname.match(/^\/api\/shares\/([A-Za-z0-9_-]{24})(?:\/(owner|revoke|state))?$/);
    if(!m)return json(res,404,{error:'Not found'});
    const item=shares.get(m[1]);if(!item)return json(res,404,{error:'Link unavailable'});
    expire(item); const status=state(item);
    if(m[2]==='owner'||m[2]==='revoke'){
     if(!safeHashEqual(item.ownerHash,(req.headers.authorization||'').replace(/^Bearer /,'')))return json(res,404,{error:'Link unavailable'});
     if(m[2]==='owner'&&req.method==='GET')return json(res,200,{state:status,createdAt:item.createdAt,expiresAt:item.expiresAt,events:item.events});
     if(m[2]==='revoke'&&req.method==='POST'){if(status==='active'){item.revoked=true;item.payload=null;event(item,'revoked');}return json(res,200,{state:state(item),expiresAt:item.expiresAt,events:item.events});}
     return json(res,405,{error:'Method not allowed'});
    }
    if(req.method!=='GET')return json(res,405,{error:'Method not allowed'});
    if(status!=='active'){if(!m[2])event(item,'access_blocked');return json(res,410,{state:status,error:'This link is no longer available'});}
    if(m[2]==='state')return json(res,200,{state:status,expiresAt:item.expiresAt});
    event(item,'ciphertext_retrieved');return json(res,200,{...item.payload,expiresAt:item.expiresAt});
   }
   if(hosted){res.writeHead(404,headers);return res.end('API only. Visit the GitHub Pages frontend.');}
   if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,headers);return res.end();}
   const rel=decodeURIComponent(pathname==='/'?'/index.html':pathname);let target=resolve(publicDir,'.'+rel);
   if(!(target.startsWith(publicDir+sep))) {res.writeHead(404,headers);return res.end();}
   if((await stat(target).catch(()=>null))?.isDirectory())target=resolve(target,'index.html');
   const content=await readFile(target).catch(()=>null);
   if(!content){res.writeHead(404,headers);return res.end('Not found');}
   const studio=!rel.startsWith('/records/');
   res.writeHead(200,{...headers,'Content-Type':MIME[extname(target)]||'application/octet-stream',...(studio?{'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}:{})});res.end(req.method==='HEAD'?undefined:content);
  }catch{if(!res.headersSent)json(res,500,{error:'An unexpected error occurred'});else res.end();}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||4175);
 const hosted=process.env.PATIENTSHARE_HOSTED_DEMO==='true';
 const allowedOrigin=hosted?process.env.PATIENTSHARE_ALLOWED_ORIGIN:null;
 if(hosted&&allowedOrigin!=='https://phemmyhorke.github.io')throw Error('Set PATIENTSHARE_ALLOWED_ORIGIN to the approved GitHub Pages origin');
 createShareServer({allowedOrigin}).listen(port,hosted?'0.0.0.0':'127.0.0.1',()=>console.log(hosted?'PatientShare synthetic exchange API ready':'PatientShare 2.0 demo at http://127.0.0.1:'+port));
}
