import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createShareServer } from '../server.mjs';
import { evaluateSelection,createPacket } from '../public/fixtures.js';
import { token, generateCode,encryptPacket,decryptPacket } from '../public/crypto.js';
test('S01 policy selection holds exact same-type sets',()=>{
 const selection=['routine-R','restricted-S'];
 assert.deepEqual(evaluateSelection(selection,false).permitted.map(r=>r.id),['routine-R']);
 assert.deepEqual(evaluateSelection(selection,true).permitted.map(r=>r.id),selection);
 assert.deepEqual(evaluateSelection(selection,false).withheld.map(r=>r.id),['restricted-S']);
 assert.deepEqual(evaluateSelection(selection,false).permitted.map(r=>r.id),['routine-R']);
});
test('selection includes only allowlisted authored fixtures and no live patient identity by default',()=>{
 const p=createPacket(['routine-R','restricted-S','live-chart-unauthorized'],false,{recipient:'Fictional clinic',createdAt:'2026-12-28T00:00:00Z',policyVersion:1});
 assert.deepEqual(p.records.map(r=>r.id),['routine-R']);assert.equal(p.patient,null);assert.ok(!JSON.stringify(p).includes('Fictional restricted-note content'));
});
test('client encryption uses authenticated random IV and code; wrong code and tampering rejected',async()=>{
 const p=createPacket(['routine-R'],false,{recipient:'Fictional clinic',createdAt:'2026-12-28T00:00:00Z',policyVersion:1});
 const secret=token(),pin=generateCode(),env=await encryptPacket(p,secret,pin);
 assert.match(pin,/^\d{6}$/);assert.ok(!JSON.stringify(env).includes('Care coordination note'));assert.notEqual((await encryptPacket(p,secret,pin)).iv,env.iv);
 assert.deepEqual(await decryptPacket(env,secret,pin),p);
 await assert.rejects(decryptPacket(env,secret,pin==='000000'?'111111':'000000'));
 const raw=env.ciphertext;await assert.rejects(decryptPacket({...env,ciphertext:(raw[0]==='A'?'B':'A')+raw.slice(1)},secret,pin));
});
test('opaque ciphertext store, owner capability, expiry and stop future access',async(t)=>{
 let now=Date.now();const srv=createShareServer({now:()=>now});srv.listen(0,'127.0.0.1');await once(srv,'listening');t.after(()=>srv.close());
 const base='http://127.0.0.1:'+srv.address().port;
 const p=createPacket(['routine-R'],false,{recipient:'Fictional clinic',createdAt:'2026-12-28T00:00:00Z',policyVersion:1});
 const secret=token(),pin=generateCode(),ownerToken=token(),env=await encryptPacket(p,secret,pin);
 const post=()=>fetch(base+'/api/shares',{method:'POST',body:JSON.stringify({...env,ownerToken,ttlMinutes:5})});
 const bad=await fetch(base+'/api/shares',{method:'POST',body:JSON.stringify({...env,ownerToken,ttlMinutes:5,plaintext:p})});assert.equal(bad.status,400);
 const cross=await fetch(base+'/api/shares',{method:'POST',headers:{Origin:'https://unrelated.example'},body:JSON.stringify({...env,ownerToken,ttlMinutes:5})});assert.equal(cross.status,403);
 const res=await post();assert.equal(res.status,201);const {id}=await res.json();
 const link=base+'/api/shares/'+id;
 const got=await (await fetch(link)).json();assert.deepEqual(await decryptPacket(got,secret,pin),p);assert.ok(!('ownerToken' in got));assert.ok(!('pin' in got));
 assert.equal((await fetch(link+'/revoke',{method:'POST',headers:{Authorization:'Bearer '+token()}})).status,404);
 const stop=await fetch(link+'/revoke',{method:'POST',headers:{Authorization:'Bearer '+ownerToken}});assert.equal((await stop.json()).state,'revoked');assert.equal((await fetch(link)).status,410);
 const owner=await (await fetch(link+'/owner',{headers:{Authorization:'Bearer '+ownerToken}})).json();assert.ok(owner.events.some(e=>e.kind==='ciphertext_retrieved'));assert.ok(owner.events.some(e=>e.kind==='revoked'));assert.ok(owner.events.some(e=>e.kind==='access_blocked'));assert.ok(!JSON.stringify(owner).includes('Care coordination note'));
 const id2=(await (await post()).json()).id;now+=300001;assert.equal((await fetch(base+'/api/shares/'+id2)).status,410);
});
