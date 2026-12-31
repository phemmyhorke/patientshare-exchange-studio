import { decryptPacket } from './crypto.js';
import { demoMode, remoteMode, exchangeFetch } from './transport.js?v=2.0.20261231';
const app=document.querySelector('#app');const url=new URL(location.href),id=url.searchParams.get('id'),secret=url.hash.slice(1);
const e=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const good=typeof id==='string'&&/^[A-Za-z0-9_-]{24}$/.test(id)&&/^[A-Za-z0-9_-]{43}$/.test(secret);
let status='locked',packet=null,expiry=null,error='',busy=false;
const shell=content=>'<header class="recipient-top"><a class="brand" href="./"><span class="brandmark">↗</span><span>PatientShare<small>RECIPIENT VIEW</small></span></a><span class="pill warm">Synthetic demonstration</span></header><main id="main" class="recipient-main" tabindex="-1">'+(demoMode?'<div class="demo-banner" role="note"><span class="demo-label">Browser-only demo</span><span>This link works only within the same browser profile. No patient data is transferred to another device.</span></div>':remoteMode?'<div class="demo-banner" role="note"><span class="demo-label">Server-backed demo</span><span>Fictional records only. Access is checked against the ephemeral sharing API.</span></div>':'')+content+'<footer class="footer-v2">Fictional patient information · No clinical use · Not a validated IPS</footer></main>';
function render(){
 if(status==='unavailable'){app.innerHTML=shell('<section class="recipient-gate card"><div class="gate-icon">×</div><p class="eyebrow">Access ended</p><h1>This shared link is unavailable.</h1><p>It may have expired, been stopped by the sender, or it may not exist in this demonstration environment. Ask the patient for a new link.</p><a class="btn" href="./">Return to PatientShare</a></section>');return;}
 if(!good){app.innerHTML=shell('<section class="recipient-gate card"><h1>Invalid sharing link</h1><p>Open the full link in the same demonstration environment.</p></section>');return;}
 if(status==='unlocked'&&packet){app.innerHTML=shell('<div class="intro"><div><p class="eyebrow">Shared record</p><h1>Shared health summary</h1><p>Prepared '+e(new Date(packet.createdAt).toLocaleString())+' · For '+e(packet.recipient)+'</p></div><span class="pill green">Decrypted in this browser</span></div><div class="notice">This is a selected snapshot, not the complete health record. Access ends at '+e(new Date(expiry).toLocaleTimeString())+'. Previously viewed or copied content cannot be recalled.</div><section class="card"><h2>'+(packet.patient?e(packet.patient.name):'Patient identity omitted')+'</h2>'+(packet.patient?'<p>Birth date: '+e(packet.patient.birthDate)+'</p>':'<p>The patient chose not to include identifying details.</p>')+'<p class="subtle">'+packet.records.length+' individually permitted records · Policy v'+e(packet.policyVersion)+'</p><p class="subtle" id="exchange-id">Exchange ID: '+e(packet.exchangeId||'Not recorded')+'</p></section><div class="recipient-records">'+packet.records.map(r=>'<section class="card"><p class="eyebrow small">'+e(r.category)+' · '+e(r.type)+'</p><h2>'+e(r.title)+'</h2><p>'+e(r.subtitle)+'</p><p>'+e(r.details)+'</p><div class="record-source"><span>'+e(r.date)+'</span><span>'+e(r.source)+'</span><span>Record '+e(r.id)+'</span></div></section>').join('')+'</div><button class="btn" id="close-view">Close view</button>');return;}
 app.innerHTML=shell('<section class="recipient-gate card"><div class="gate-icon">↗</div><p class="eyebrow">Protected snapshot</p><h1>Unlock your health summary</h1><p>Enter the six-digit code supplied separately by the patient. The records decrypt only in this browser.</p><form id="unlock-form"><label class="field">Recipient passcode<input id="passcode" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" required placeholder="000000"></label>'+(error?'<div class="alert" role="alert">'+e(error)+'</div>':'')+'<button class="btn primary full" '+(busy?'disabled':'')+'>'+(busy?'Unlocking…':'Unlock summary')+'</button></form><p class="subtle">This is a synthetic demonstration. Do not enter patient information.</p></section>');
}
async function check(){
 if(!good||status==='unavailable')return;
 try{const res=await exchangeFetch('/api/shares/'+id+'/state',{cache:'no-store'});
 if(res.status===404||res.status===410){packet=null;status='unavailable';render();}
 else if(!res.ok&&status==='unlocked'){packet=null;status='locked';error='Unable to verify active access. Reopen when connected.';render();}
 }catch{if(status==='unlocked'){packet=null;status='locked';error='Connection lost. Access cannot be verified.';render();}}
}
app.addEventListener('submit',async event=>{
 if(event.target.id!=='unlock-form')return;event.preventDefault();if(busy||!good)return;
 const code=document.querySelector('#passcode').value;if(!/^\d{6}$/.test(code))return;
 busy=true;error='';render();
 try{
  const res=await exchangeFetch('/api/shares/'+id,{cache:'no-store'});
  if(res.status===404||res.status===410){status='unavailable';packet=null;return;}
  if(!res.ok)throw Error('Retrieval failed');
  const envelope=await res.json();const decoded=await decryptPacket(envelope,secret,code);
  if(decoded?.format!=='PatientShare demo snapshot v1'||decoded.synthetic!==true||!Array.isArray(decoded.records)||decoded.records.length>20)throw Error('Unexpected package');
  // Close the race between decrypting and the owner stopping the link.
  const verify=await exchangeFetch('/api/shares/'+id+'/state',{cache:'no-store'});if(!verify.ok){status='unavailable';packet=null;return;}
  expiry=envelope.expiresAt;packet=decoded;status='unlocked';
 }catch{packet=null;status='locked';error='Could not unlock the summary. Check the code and original link.';}
 finally{busy=false;render();}
});
app.addEventListener('click',ev=>{if(ev.target.id==='close-view'){packet=null;status='locked';error='';render();}});
setInterval(check,2000);window.addEventListener('focus',check);render();check();
