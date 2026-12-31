import { decryptPacket } from './crypto.js';
import { demoMode, exchangeFetch } from './transport.js?v=2.1.20261231';
import { VERSION, e, icon, plural, fmtDate, fmtTime, timeLeft, tidy, newestFirst } from './ui.js?v=2.1.20261231.typeqa';
const app=document.querySelector('#app'),url=new URL(location.href),id=url.searchParams.get('id'),secret=url.hash.slice(1);
const good=typeof id==='string'&&/^[A-Za-z0-9_-]{24}$/.test(id)&&/^[A-Za-z0-9_-]{43}$/.test(secret);
let status='locked',packet=null,expiry=null,error='',busy=false;
const ORDER=['Allergies','Medications','Conditions','Results','Immunizations','Procedures','Visits','Documents'];

const shell=content=>'<div class="strip"><p>Demo with fictional records. Not for clinical use.</p></div><header class="bar"><div class="bar-in"><p class="brand"><span class="mark">'+icon('mark')+'</span><span class="brand-copy">PatientShare<small>Shared records</small></span></p></div></header><main id="main" class="page page-recipient" tabindex="-1">'+content+'</main><footer class="foot"><p>All patients, clinics and records here are made up.</p><p>Version '+VERSION+' by Femi Oke</p></footer>';
const gate=(ic,title,text,rest='')=>shell('<section class="gate"><span class="gate-icon">'+icon(ic)+'</span><h1 tabindex="-1">'+title+'</h1><p>'+text+'</p>'+rest+'</section>');

function render(){
 if(status==='unavailable'){app.innerHTML=gate('alert','This link no longer works','It reached its time limit, the patient stopped it, or it was never created here. Ask the patient for a new link.');return;}
 if(!good){app.innerHTML=gate('alert','This link is incomplete','Part of the address is missing. Ask the patient to send the full link, or scan the QR code again.');return;}
 if(status==='unlocked'&&packet){app.innerHTML=shell(summary());return;}
 app.innerHTML=gate('lock','Open shared health records','A patient chose these records for you. Enter the six-digit passcode they gave you.',
  '<form id="unlock-form"><label class="field" for="passcode">Passcode<input id="passcode" class="code" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" required'+(error?' aria-invalid="true" aria-describedby="unlock-error"':'')+'></label>'+(error?'<div class="alert" role="alert" id="unlock-error">'+icon('alert')+'<p>'+e(error)+'</p></div>':'')+'<button class="btn btn-main" '+(busy?'disabled':'')+'>'+(busy?'Opening…':'Open records')+'</button></form><p class="quiet">'+(demoMode?'This demo link works only in the browser that created it.':'The records are decrypted on this device.')+'</p>');
}
function summary(){
 const records=newestFirst(packet.records),groups=ORDER.map(c=>[c,records.filter(r=>r.category===c)]).filter(([,list])=>list.length);
 const other=records.filter(r=>!ORDER.includes(r.category));if(other.length)groups.push(['Other',other]);
 return '<div class="head"><div><h1 tabindex="-1">Shared health records</h1><p>For '+e(packet.recipient)+'</p></div><button class="btn" id="close-view">Close records</button></div>'
 +'<section class="who"><div><h2>'+(packet.patient?e(packet.patient.name):'Patient not named')+'</h2><p>'+(packet.patient?'Born '+fmtDate(packet.patient.birthDate):'The patient chose not to include their name or birth date. Confirm who they are before using this information.')+'</p></div><p class="ends">Access ends in <b data-ends="'+Number(new Date(expiry))+'">'+timeLeft(new Date(expiry).getTime())+'</b><span>at '+fmtTime(expiry)+'</span></p></section>'
 +'<p class="notice">'+icon('alert')+'<span>This is a selection, not the full health record. A missing item does not mean there is none.</span></p>'
 +'<div class="received">'+groups.map(([category,list])=>'<section><h2>'+e(category)+'</h2><ul>'+list.map(r=>'<li data-record-id="'+e(r.id)+'"><div><h3>'+e(r.title)+'</h3><p class="value">'+e(tidy(r.subtitle))+'</p><p>'+e(r.details)+'</p></div><p class="row-meta"><span>'+fmtDate(r.date)+'</span><span>'+e(r.source)+'</span></p></li>').join('')+'</ul></section>').join('')+'</div>'
 +'<details class="tech"><summary>Technical details</summary><dl><dt>Prepared</dt><dd>'+fmtDate(packet.createdAt.slice(0,10))+', '+fmtTime(packet.createdAt)+'</dd><dt>Exchange ID</dt><dd id="exchange-id">'+e(packet.exchangeId||'Not recorded')+'</dd><dt>Permission version</dt><dd>'+e(packet.policyVersion)+'</dd><dt>Records</dt><dd>'+records.map(r=>e(r.type)+' '+e(r.id)).join('<br>')+'</dd></dl><p>'+plural(records.length,'record')+'. Not a certified SMART Health Link or International Patient Summary.</p></details>';
}
function focusTitle(){document.querySelector('h1')?.focus({preventScroll:true});window.scrollTo(0,0);}
async function check(){
 if(!good||status==='unavailable')return;
 try{const res=await exchangeFetch('/api/shares/'+id+'/state',{cache:'no-store'});
 if(res.status===404||res.status===410){packet=null;status='unavailable';render();focusTitle();}
 else if(!res.ok&&status==='unlocked'){packet=null;status='locked';error='We could not check that this link still works. Try again when you are connected.';render();}
 }catch{if(status==='unlocked'){packet=null;status='locked';error='The connection was lost, so the records were closed. Enter the passcode to try again.';render();}}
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
 }catch{packet=null;status='locked';error='That did not open the records. Check the passcode, and make sure you have the full link.';}
 finally{busy=false;render();if(status==='locked')document.querySelector('#passcode')?.focus();else focusTitle();}
});
app.addEventListener('click',ev=>{if(ev.target.closest('#close-view')){packet=null;status='locked';error='';render();focusTitle();}});
setInterval(check,2000);
setInterval(()=>document.querySelectorAll('[data-ends]').forEach(el=>{el.textContent=timeLeft(Number(el.dataset.ends));}),1000);
window.addEventListener('focus',check);render();check();
