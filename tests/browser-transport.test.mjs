import test from 'node:test';
import assert from 'node:assert/strict';
import { createBrowserTransport } from '../public/transport.js';
import { token, encryptPacket, decryptPacket } from '../public/crypto.js';
import { evaluateSelection, createPacket } from '../public/fixtures.js';
function store(){const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
const setup=()=>{let now=1000000;const storage=store();return {storage,request:createBrowserTransport(storage,{now:()=>now}),advance:ms=>now+=ms}};
async function publish(request,records=['routine-R']){
 const owner=token(),secret=token(),pin='458921';
 const envelope=await encryptPacket({synthetic:true,records},secret,pin);
 const reply=await request('/api/shares',{method:'POST',body:JSON.stringify({...envelope,ownerToken:owner,ttlMinutes:5})});
 assert.equal(reply.status,201);
 return {...await reply.json(),owner,secret,pin,envelope};
}
test('Pages transport stores opaque payload and permits same-browser recipient retrieval',async()=>{
 const {request,storage}=setup();const s=await publish(request);const stored=storage.getItem(storage.key(0));
 assert.ok(!stored.includes('routine-R')&&!stored.includes(s.owner)&&!stored.includes(s.secret)&&!stored.includes(s.pin));
 const res=await request('/api/shares/'+s.id);assert.equal(res.status,200);
 assert.deepEqual((await decryptPacket(await res.json(),s.secret,s.pin)).records,['routine-R']);
 const owner=await request('/api/shares/'+s.id+'/owner',{headers:{Authorization:'Bearer '+s.owner}});
 assert.deepEqual((await owner.json()).events.map(e=>e.kind),['created','ciphertext_retrieved']);
});
test('Pages transport denies unauthorized owner and revocation attempts',async()=>{
 const {request}=setup(),s=await publish(request);
 assert.equal((await request('/api/shares/'+s.id+'/owner')).status,404);
 assert.equal((await request('/api/shares/'+s.id+'/revoke',{method:'POST',headers:{Authorization:'Bearer '+token()}})).status,404);
 assert.equal((await request('/api/shares/'+s.id+'/state')).status,200);
});
test('Pages transport stops future retrieval and records blocked attempts',async()=>{
 const {request,storage}=setup(),s=await publish(request,['routine-R','restricted-S']);
 assert.equal((await request('/api/shares/'+s.id+'/revoke',{method:'POST',headers:{Authorization:'Bearer '+s.owner}})).status,200);
 assert.equal((await request('/api/shares/'+s.id+'/state')).status,410);
 assert.equal((await request('/api/shares/'+s.id)).status,410);
 const item=JSON.parse(storage.getItem(storage.key(0)));assert.equal(item.payload,null);
 assert.deepEqual(item.events.map(e=>e.kind),['created','revoked','access_blocked']);
});
test('Pages transport expires stored encrypted payload and denies retrieval',async()=>{
 const {request,advance,storage}=setup(),s=await publish(request);
 advance(300000);assert.equal((await request('/api/shares/'+s.id)).status,410);
 assert.equal(JSON.parse(storage.getItem(storage.key(0))).payload,null);
});
test('Pages transport rejects missing storage, invalid envelope, and unknown link',async()=>{
 const {request}=setup();
 assert.equal((await request('/api/shares',{method:'POST',body:'{}'})).status,400);
 assert.equal((await request('/api/shares/'+'A'.repeat(24))).status,404);
 const failing=createBrowserTransport({get length(){throw Error('disabled')}});
 assert.equal((await failing('/api/shares',{method:'POST',body:'{}'})).status,503);
});
test('Pages browser storage is deliberately isolated between browser profiles',async()=>{
 const a=setup(),b=setup(),s=await publish(a.request);
 assert.equal((await b.request('/api/shares/'+s.id)).status,404);
});
