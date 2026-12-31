import { PATIENT, RECORDS, CATEGORIES, evaluateSelection, createPacket } from './fixtures.js';
import { token, generateCode, encryptPacket } from './crypto.js';
import { renderQR } from './vendor/qr.js';
import { demoMode, remoteMode, exchangeFetch } from './transport.js?v=2.1.20261231';
import { VERSION, e, icon, plural, fmtDate, fmtTime, timeLeft, tidy, newestFirst, groupByMonth, timeline } from './ui.js?v=2.1.20261231.typeqa';

const app=document.querySelector('#app'),ann=document.querySelector('#announce'),toast=document.querySelector('#toast');
const READER='https://phemmyhorke.github.io/patientshare-smart-on-fhir/',SOURCE='https://github.com/phemmyhorke/patientshare-exchange-studio';
const CLINICS=['Lakeside Specialist Clinic','Cedar Family Health'];
const NAV=[['overview','home','Overview','Overview'],['records','records','Records','My records'],['share','share','Share','Share workspace'],['links','shield','Links','Access manager'],['activity','activity','Activity','Activity &amp; evidence']];
const PARENT={review:'share',ready:'share'};

let view='welcome',demoOpened=false,category='All',search='',selected=new Set(),grant=false,version=1,identity=false,recipient=CLINICS[0],ttl=15;
let shares=[],audit=[],currentId=null,busy=false,slow=false,error='',detail=null,opener=null,qrError=false,toastTimer,drawnActive=0;

const isActive=s=>s?.state==='active'&&s.expiresAt>Date.now();
const activeShares=()=>shares.filter(isActive);
const current=()=>shares.find(s=>s.id===currentId);
const isoNow=()=>new Date().toISOString();
function observe(kind,detail='',evidence={}){audit.unshift({kind,detail,at:Date.now(),...evidence});}
function announce(text){ann.textContent=text;}
function confirmAction(text){announce(text);toast.textContent=text;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),3200);}

/* Navigation. Each screen has an address, so the browser's Back button works. */
function allowed(v){
 if(!v||v==='welcome'||!demoOpened)return 'welcome';
 if(v==='review'&&!selected.size)return 'share';
 if(v==='ready'&&!current())return 'links';
 return NAV.some(([id])=>id===v)||PARENT[v]?v:'welcome';
}
function show(v){view=allowed(v);error='';detail=null;render();document.querySelector('h1')?.focus({preventScroll:true});window.scrollTo(0,0);}
function go(v){const next=allowed(v);if(location.hash.slice(1)===next)show(next);else location.hash=next;}
window.addEventListener('hashchange',()=>show(location.hash.slice(1)));

function render(){
 const el=document.activeElement,focusKey=el?.dataset?.k||el?.id;
 const section=PARENT[view]||view;
 drawnActive=activeShares().length;
 const welcomeView=view==='welcome';
 const longLabel=welcomeView?'Home':NAV.find(n=>n[0]===section)?.[3]||'Overview';
 const visibleNav=welcomeView?[['welcome','home','Home','Home']]:NAV;
 app.innerHTML='<div class="strip workspace-top"><div class="crumb">'+(welcomeView?'':'<button class="home-link" data-act="go" data-view="welcome">Home</button>'+icon('chevron'))+'<span>'+(welcomeView?'Exchange Studio':'Patient workspace')+'</span>'+icon('chevron')+'<b>'+longLabel+'</b></div><div class="top-status"><span class="synthetic-badge">Synthetic data only</span><span class="demo-disclaimer">Not for clinical use</span>'+(welcomeView?'':'<span class="top-avatar" aria-hidden="true">AB</span>')+'</div></div>'
 +'<header class="bar"><div class="bar-in"><button class="brand" data-act="go" data-view="welcome" aria-label="PatientShare, return home"><span class="mark">'+icon('share')+'</span><span class="brand-copy">PatientShare<small>Exchange studio</small></span></button><p class="rail-label">Patient workspace</p><nav aria-label="Main">'
 +visibleNav.map(([id,ic,label,long])=>'<button class="tab" aria-label="'+label+(id==='share'&&selected.size?', '+selected.size+' selected':'')+'" data-k="nav-'+id+'" data-act="go" data-view="'+id+'"'+(section===id?' aria-current="page"':'')+'>'+icon(ic)+'<span class="tab-long">'+long+'</span><span class="tab-short">'+label+'</span>'+(id==='share'&&selected.size?'<b class="count" aria-label="'+selected.size+' selected">'+selected.size+'</b>':'')+'</button>').join('')
 +'</nav><div class="rail-caption"><a class="reader-link" href="'+READER+'" target="_blank" rel="noopener noreferrer">'+icon('link')+'<span><b>SMART reader</b><small>Read-only sandbox</small></span>'+icon('arrow')+'</a><div class="rail-privacy">'+icon('shield')+'<div><b>Privacy by design</b><p>Controlled synthetic research environment.</p></div></div><p class="rail-version">v'+VERSION+' · Femi Oke</p></div></div></header><main id="main" class="page page-'+view+'">'
 +(view==='overview'?modeBanner():(!welcomeView&&(remoteMode||demoMode&&location.hostname.endsWith('.github.io'))?'<div class="mode-inline"><span>'+(demoMode?'Browser-only demonstration':'Server-backed demonstration')+'</span>'+modeLink()+'</div>':''))
 +(error?'<div class="alert" role="alert">'+icon('alert')+'<p>'+e(error)+'</p></div>':'')
 +({welcome,overview,records,share:choose,review,ready,links,activity})[view]()
 +'</main><footer class="foot"><p>All patients, clinics and records here are made up.</p><p>Version '+VERSION+' by Femi Oke</p><p><a href="'+READER+'" target="_blank" rel="noopener noreferrer">Original SMART reader</a><a href="'+SOURCE+'" target="_blank" rel="noopener noreferrer">Project source</a></p></footer>'
 +(detail?detailDialog():'');
 const dialog=document.querySelector('dialog');
 if(dialog){dialog.showModal();dialog.addEventListener('cancel',ev=>{ev.preventDefault();closeDetail();});}
 else if(focusKey)(document.querySelector('[data-k="'+CSS.escape(focusKey)+'"]')||document.getElementById(focusKey))?.focus({preventScroll:true});
 const canvas=document.querySelector('#qr');
 if(canvas&&!qrError)renderQR(canvas,shareLink(current())).catch(()=>{qrError=true;error='The QR code could not be drawn. Copy the link instead.';render();});
}
function modeLink(){
 if(demoMode&&location.hostname.endsWith('.github.io'))return '<a href="./">Switch to sharing across devices</a>';
 if(remoteMode)return '<a href="?demo=browser">Switch to this browser only</a>';
 return '';
}
const heading=(title,text,action='')=>'<div class="head"><div><h1 tabindex="-1">'+title+'</h1>'+(text?'<p>'+text+'</p>':'')+'</div>'+action+'</div>';

/* Home is a choice, never an implicitly opened patient chart. */
function welcome(){
 const resume=demoOpened?'Resume fictional chart':'Explore a fictional chart';
 return heading('Your health information','Choose how you want to explore PatientShare.')
 +'<section class="entry-paths" aria-label="Choose a record source">'
 +'<article class="entry-card exchange-entry"><div class="entry-body"><span class="entry-icon">'+icon('records')+'</span><h2>Explore a fictional chart</h2><p>Use a prepared chart to select records, preview permissions and control future sharing.</p><button class="btn btn-main" data-act="open-demo">'+resume+' '+icon('arrow')+'</button></div><div class="entry-meta"><span>'+icon('shield')+' Selective disclosure</span><span>'+icon('share')+' Time-limited links</span><span>'+icon('activity')+' Activity and evidence</span></div></article>'
 +'<article class="entry-card smart-entry"><div class="entry-body"><span class="entry-icon">'+icon('link')+'</span><h2>Connect a SMART sandbox record</h2><p>Choose a synthetic patient through the SMART Health IT sandbox and approve read-only access to their records.</p><a class="btn" href="'+READER+'" target="_blank" rel="noopener noreferrer">Open SMART reader '+icon('arrow')+'</a></div><div class="entry-meta"><span>'+icon('lock')+' Read-only authorization</span><span>'+icon('records')+' Retrieve FHIR records</span><span>'+icon('check')+' Separate reader</span></div></article></section>'
 +'<section class="entry-note" aria-label="Demonstration boundaries">'+icon('shield')+'<div><h2>Synthetic records only</h2><p>The Exchange Studio demonstrates secure sharing with fictional data. The SMART reader is separate; connected sandbox records are not imported into the sharing workspace. Neither is a clinical service.</p><div class="entry-mode">'+modeBanner()+'</div></div></section>';
}

/* Overview: restore the launch dashboard as a product introduction, not a marketing page. */
function modeBanner(){
 const message=demoMode?'Fictional records only. Links work in this browser, not across devices.':remoteMode?'Fictional records only. Links work across devices; the demo server may take a minute to start.':'Fictional records only. Local sharing service.';
 return '<div class="mode-banner" role="note"><span class="mode-tag">'+(demoMode?'Browser-only demo':remoteMode?'Server-backed demo':'Local demo')+'</span><p>'+message+'</p>'+modeLink()+'</div>';
}
function overview(){
 const live=activeShares()[0],more=activeShares().length-1;
 const clinics=new Set(RECORDS.map(r=>r.source)).size;
 const initials=PATIENT.name.split(' ').map(n=>n[0]).slice(0,2).join('');
 const stats=[[RECORDS.length,'Chart records','records'],[clinics,'Care sources','link'],[activeShares().length,'Active links','shield']];
 return '<div class="head overview-intro"><div><h1 tabindex="-1">Health information, on your terms.</h1><p>Your chart, sharing permissions and current access.</p></div><button class="btn btn-main" data-act="start">'+icon('share')+' Start sharing</button></div>'
 +'<section class="patient-strip" aria-label="Synthetic patient summary"><div class="patient-ident"><span class="avatar" aria-hidden="true">'+e(initials)+'</span><div><h2>'+e(PATIENT.name)+'</h2><p><span>Fictional patient</span><span class="patient-dob">Born '+fmtDate(PATIENT.birthDate)+'</span></p></div></div><div class="patient-meta"><span>Demo patient ID</span><b>'+e(PATIENT.id)+'</b></div><div class="patient-meta"><span>Record source</span><b>Authored synthetic chart</b></div></section>'
 +'<section class="dashboard-stats" aria-label="Record and sharing summary">'+stats.map(([n,label,ic])=>'<div class="stat-card"><div><b>'+n+'</b><span>'+label+'</span></div><span class="stat-symbol">'+icon(ic)+'</span></div>').join('')+'</section>'
 +'<section class="privacy-hero" aria-labelledby="privacy-hero-title"><div class="hero-copy"><h2 id="privacy-hero-title">Share the right information.<br>Keep the rest private.</h2><p>Preview what a recipient will see before you share.</p><button class="btn hero-btn" data-act="go" data-view="records">Explore my records '+icon('arrow')+'</button></div><div class="hero-flow" aria-label="Select records, check permissions, and prepare the permitted recipient snapshot"><div class="flow-card"><span class="flow-icon">'+icon('records')+'</span><div><b>Select records</b><small>Your chart</small></div></div><div class="flow-line" aria-hidden="true"></div><div class="flow-card flow-gate"><span class="flow-icon">'+icon('lock')+'</span><div><b>Check permission</b><small>Current consent</small></div></div><div class="flow-line" aria-hidden="true"></div><div class="flow-card"><span class="flow-icon">'+icon('share')+'</span><div><b>Recipient view</b><small>Permitted records</small></div></div></div></section>'
 +'<div class="split dashboard-grid"><section class="record-card"><div class="section-head"><div><h2>Health history</h2></div><button class="link" data-act="go" data-view="records">View all '+icon('arrow')+'</button></div><ul class="list">'
 +newestFirst(RECORDS).slice(0,6).map(r=>'<li><button class="row row-open" data-k="open-'+r.id+'" data-act="detail" data-id="'+r.id+'">'+overviewIcon(r)+rowText(r,true)+'</button></li>').join('')+'</ul></section>'
 +'<aside class="panel privacy-panel"><h2>What stays private?</h2><div class="privacy-state'+(grant?' granted':'')+'"><span class="record-icon private-icon">'+icon('lock')+'</span><div><b>Confidential counseling note</b><p>'+(grant?'Separate permission active':'Separate permission required')+'</p></div><span class="permission-tag">'+(grant?'Allowed':'Withheld')+'</span></div><p>The note is withheld by default. Separate permission is required for the selected clinic.</p><button class="btn btn-light" data-act="example">Try selective disclosure '+icon('arrow')+'</button>'
 +(live?'<div class="active-summary"><p class="panel-status">Active sharing</p><h3>'+e(live.recipient)+'</h3><p>'+plural(live.count,'record')+' &middot; Ends in <b data-ends="'+live.expiresAt+'">'+timeLeft(live.expiresAt)+'</b>'+(more?' &middot; '+plural(more,'other link'):'')+'</p><button class="btn btn-ghost" data-act="open-share" data-id="'+live.id+'">Show QR and passcode</button><button class="link" data-act="go" data-view="links">Manage links</button></div>':'<div class="active-summary"><p class="panel-status">No active links</p><p>You have not shared any records in this session.</p><button class="link" data-act="go" data-view="links">Access manager '+icon('arrow')+'</button></div>')+'</aside></div>';
}
function overviewIcon(r){
 const type={Documents:'records',Visits:'visit',Results:'pulse',Medications:'pill',Allergies:'alert',Conditions:'pulse',Immunizations:'visit',Procedures:'visit'}[r.category]||'records';
 return '<span class="record-icon'+(r.restricted?' private-icon':'')+'" aria-hidden="true">'+icon(r.restricted?'lock':type)+'</span>';
}
function rowText(r,hasIcon=false){
 return '<span class="row-main"><span class="row-title">'+(r.restricted&&!hasIcon?icon('lock'):'')+e(r.title)+'</span><span class="row-value">'+(r.restricted?'Private. Shared only if you allow it.':e(tidy(r.subtitle)))+'</span></span><span class="row-meta"><span>'+fmtDate(r.date)+'</span><span>'+e(r.source)+'</span></span>';
}

/* Records, and step 1 of sharing, use the same picker. */
function picker(){
 const shown=RECORDS.filter(r=>(category==='All'||r.category===category)&&(r.title+' '+r.subtitle+' '+r.source+' '+r.category+' '+r.type).toLowerCase().includes(search.trim().toLowerCase()));
 return '<div class="tools"><label class="search"><span class="sr-only">Search records</span>'+icon('search')+'<input id="search" type="search" autocomplete="off" placeholder="Search by medicine, result or clinic" value="'+e(search)+'"></label><div class="chips" role="group" aria-label="Record type">'
 +CATEGORIES.map(c=>'<button class="chip" data-k="cat-'+c+'" data-act="filter" data-cat="'+c+'" aria-pressed="'+(c===category)+'">'+c+'</button>').join('')+'</div></div>'
 +(shown.length?groupByMonth(shown).map(g=>'<section class="month"><h2>'+g.month+'</h2><ul class="list">'+g.records.map(r=>'<li class="row pick'+(selected.has(r.id)?' on':'')+'"><label><input type="checkbox" data-k="pick-'+r.id+'" data-pick="'+r.id+'"'+(selected.has(r.id)?' checked':'')+'>'+rowText(r)+'</label><button class="link" data-k="detail-'+r.id+'" data-act="detail" data-id="'+r.id+'" aria-label="Details for '+e(r.title)+', '+fmtDate(r.date)+'">Details</button></li>').join('')+'</ul></section>').join('')
 :'<div class="empty"><h2>No records match</h2><p>Try another word or record type.</p><button class="btn" data-act="reset-search">Show all records</button></div>')
 +selectionBar();
}
function selectionBar(){
 if(!selected.size)return '';
 const {withheld}=evaluateSelection(selected,grant);
 return '<div class="tray" role="region" aria-label="Selected records"><p><b>'+plural(selected.size,'record')+' selected</b>'+(withheld.length?'<span>'+withheld.length+' stays private</span>':'')+'</p><button class="btn btn-ghost" data-act="clear">Clear</button><button class="btn btn-light" data-act="go" data-view="review">Review</button></div>';
}
function records(){return heading('My records','Read individual records or select the ones you want to share.')+picker();}

/* Sharing: choose, review, hand over */
function steps(n){
 return '<ol class="steps" aria-label="Sharing steps">'+['Choose','Review','Hand over'].map((label,i)=>'<li class="'+(i+1<n?'done':i+1===n?'now':'')+'"'+(i+1===n?' aria-current="step"':'')+'><span>'+(i+1<n?icon('check'):i+1)+'</span>'+label+(i+1<n?'<span class="sr-only"> (done)</span>':'')+'</li>').join('')+'</ol>';
}
function choose(){
 return steps(1)+heading('Choose what to share','Select only the records the clinic needs.','<button class="btn" data-act="example">Try an example</button>')+picker();
}
function review(){
 const {permitted,withheld}=evaluateSelection(selected,grant);
 const affected=shares.filter(s=>s.restricted&&isActive(s)).length;
 const privateRow=RECORDS.find(r=>r.restricted&&selected.has(r.id));
 const permission=privateRow?'<div class="permit"><div><b id="permit-label">Allow the private note</b><p>'+(grant?(affected?'Turning this off also stops '+plural(affected,'active link')+' that include'+(affected===1?'s':'')+' it.':'You can turn this off at any time.'):'It needs its own permission, just for '+e(recipient)+'.')+'</p></div><button class="switch" data-k="grant" data-act="grant" role="switch" aria-checked="'+grant+'" aria-labelledby="permit-label"'+(busy?' disabled':'')+'><span></span></button></div>':'';
 return steps(2)+heading('Check before you share','Confirm the recipient, permissions and link duration before sharing.')
 +'<div class="split split-review"><section class="sheet" aria-label="What will be shared"><div class="sheet-out"><div class="sheet-top"><span class="kicker">Recipient preview</span><span class="sheet-tag">'+plural(permitted.length,'record')+'</span></div><h2>'+e(recipient)+' will see</h2><p class="sheet-who">'+(identity?e(PATIENT.name)+', born '+fmtDate(PATIENT.birthDate):'No name or birth date')+'</p>'
 +(permitted.length?'<ul>'+newestFirst(permitted).map(r=>'<li>'+icon('check')+'<span><b>'+e(r.title)+'</b><small>'+e(r.restricted?'Private note, allowed by you':tidy(r.subtitle))+'</small></span><time datetime="'+r.date+'">'+fmtDate(r.date)+'</time></li>').join('')+'</ul>':'<p class="sheet-none">Nothing yet. Allow the private note below, or choose other records.</p>')
 +(grant?permission:'')+'</div>'
 +(withheld.length?'<div class="sheet-stay"><div class="sheet-top"><h2>Stays with you</h2><span class="sheet-tag">'+plural(withheld.length,'record')+'</span></div><ul>'+withheld.map(r=>'<li>'+icon('lock')+'<span><b>'+e(r.title)+'</b><small>The clinic will not receive this note.</small></span></li>').join('')+'</ul>'+permission+'</div>':'')
 +'</section>'
 +'<section class="settings"><h2>Sharing settings</h2>'
 +'<label class="field" for="recipient">Who is it for?<select id="recipient"'+(busy?' disabled':'')+'>'+CLINICS.map(c=>'<option'+(c===recipient?' selected':'')+'>'+e(c)+'</option>').join('')+'</select></label>'
 +'<fieldset class="field"><legend>How long should the link work?</legend><div class="seg">'+[5,15,30].map(m=>'<label><input type="radio" name="ttl" data-k="ttl-'+m+'" value="'+m+'"'+(m===ttl?' checked':'')+(busy?' disabled':'')+'><span>'+m+' min</span></label>').join('')+'</div></fieldset>'
 +'<label class="tick"><input id="identity" type="checkbox"'+(identity?' checked':'')+(busy?' disabled':'')+'><span>Include my name and birth date<small>'+(identity?'The clinic will see who these records belong to.':'Without it, the clinic cannot tell whose records these are.')+'</small></span></label>'
 +'<button class="link" data-act="go" data-view="share">Change selected records</button></section>'
 +'</div><div class="act"><button class="btn btn-main" data-k="create" data-act="create"'+(!permitted.length||busy?' disabled':'')+'>'+(busy?'Creating link…':'Create secure link')+'</button><p>'+(slow?'The demo server is waking up. This can take up to a minute.':'The records are encrypted on this device first.')+'</p></div>';
}
function shareLink(s){const u=new URL('./recipient.html',location.href);u.search='';u.searchParams.set('id',s.id);if(demoMode)u.searchParams.set('demo','browser');u.hash=s.secret;return u.href;}
function ready(){
 const s=current();
 if(!isActive(s)||!s.secret)return heading(s.state==='revoked'?'You stopped this link':'This link has ended',e(s.recipient)+' can no longer open the records with it. Anything already viewed or copied cannot be taken back.')+'<div class="act act-start"><button class="btn btn-main" data-act="go" data-view="review">Create a new link</button><button class="btn" data-act="go" data-view="links">See all links</button></div>';
 return steps(3)+heading('Your link is ready','For '+e(s.recipient)+'. Give them the QR code or link, and tell them the passcode separately.')
 +'<section class="panel handover" aria-label="Link and passcode"><div class="qr">'+(qrError?'<p>QR code unavailable. Copy the link instead.</p>':'<canvas id="qr" width="220" height="220" role="img" aria-label="QR code for the secure link"></canvas>')+'</div><div class="handover-main"><p class="label">Passcode</p><p class="pin" aria-label="'+s.pin.split('').join(' ')+'"><span>'+s.pin.slice(0,3)+'</span><span>'+s.pin.slice(3)+'</span></p><p>The QR code does not contain the passcode. The clinic needs both.</p><div class="buttons"><button class="btn btn-light" data-k="copy-link" data-act="copy" data-id="'+s.id+'">Copy link</button><button class="btn btn-ghost" data-k="copy-pin" data-act="copy-pin" data-id="'+s.id+'">Copy passcode</button><a class="btn btn-ghost" href="'+e(shareLink(s))+'" target="_blank" rel="noopener noreferrer">See what they see</a></div></div>'
 +'<div class="handover-end"><p>Ends in <b data-ends="'+s.expiresAt+'">'+timeLeft(s.expiresAt)+'</b><span>at '+fmtTime(s.expiresAt)+'</span></p><button class="btn btn-stop" data-k="stop-'+s.id+'" data-act="stop" data-id="'+s.id+'"'+(busy?' disabled':'')+'>Stop sharing now</button></div></section>'
 +'<section class="inside"><h2>In this link</h2><ul>'+s.titles.map(t=>'<li>'+icon('check')+e(t)+'</li>').join('')+'</ul><p>'+(demoMode?'In this mode the link opens only in this browser, in another tab.':'Keep this page open to manage the link. It may also be lost if the demo server restarts.')+'</p><button class="link" data-act="again">Share something else</button></section>';
}

/* Links */
function links(){
 const on=shares.filter(isActive),off=shares.filter(s=>!isActive(s));
 const card=s=>'<li class="linkrow"><div><h3>'+e(s.recipient)+'</h3><p>'+e(s.titles.join(', '))+'</p></div>'+(isActive(s)?'<p class="ends">Ends in <b data-ends="'+s.expiresAt+'">'+timeLeft(s.expiresAt)+'</b></p><div class="buttons"><button class="btn" data-act="open-share" data-id="'+s.id+'">Show QR and passcode</button><button class="btn btn-stop" data-k="stop-'+s.id+'" data-act="stop" data-id="'+s.id+'"'+(busy?' disabled':'')+'>Stop sharing</button></div>':'<p class="ends">'+(s.state==='revoked'?'Stopped by you':'Ended at '+fmtTime(s.expiresAt))+'</p>')+'</li>';
 return heading('Links','Manage active links and stop future access.',shares.length?'<button class="btn btn-main" data-act="start">Share records</button>':'')
 +(shares.length?'<section><h2>Active links</h2>'+(on.length?'<ul class="links">'+on.map(card).join('')+'</ul>':'<p class="quiet">No active links.</p>')+'</section>'+(off.length?'<section><h2>Ended</h2><ul class="links ended">'+off.map(card).join('')+'</ul></section>':'')+'<p class="quiet">Stopping a link blocks new downloads. It cannot take back records already viewed or copied. Reloading this page removes your control of these links.</p>'
 :'<div class="empty"><h2>You have not shared anything yet</h2><p>When you do, each link appears here with its time left and a button to stop it.</p><button class="btn btn-main" data-act="start">Share records</button></div>');
}

/* Activity */
function activity(){
 const items=timeline(audit,shares);
 return heading('Activity','Review sharing decisions, link activity and retained evidence.','<div class="buttons">'+(shares.length?'<button class="btn" data-k="refresh" data-act="refresh-all"'+(busy?' disabled':'')+'>'+(busy?'Checking…':'Check for new activity')+'</button>':'')+'<button class="btn" data-act="export">Download log</button></div>')
 +'<ol class="timeline">'+items.map(ev=>'<li class="'+(ev.fromLink?'from-link':'')+'"><time datetime="'+new Date(ev.at).toISOString()+'">'+fmtTime(ev.at)+'</time><div><h2>'+e(ev.title)+'</h2>'+(ev.detail?'<p>'+e(ev.detail)+'</p>':'')+(ev.shareId||ev.exchangeId?'<details><summary>Technical details</summary><dl>'+(ev.shareId?'<dt>Link ID</dt><dd>'+e(ev.shareId.slice(0,8))+'…</dd>':'')+(ev.exchangeId?'<dt>Exchange ID</dt><dd>'+e(ev.exchangeId)+'</dd>':'')+(ev.policyVersion?'<dt>Permission version</dt><dd>'+e(ev.policyVersion)+'</dd>':'')+'</dl></details>':'')+'</div></li>').join('')+'</ol>'
 +'<p class="quiet">A download means the encrypted file was fetched. It does not prove who opened it or that anyone read it. This log never includes what is in your records, and it is not compliance evidence.</p>';
}

function detailDialog(){
 const r=RECORDS.find(x=>x.id===detail),on=selected.has(r.id);
 return '<dialog aria-labelledby="dialog-title"><button class="x" data-act="close" aria-label="Close">'+icon('close')+'</button><h2 id="dialog-title">'+e(r.title)+'</h2><p class="lead">'+e(r.restricted?'Private note':tidy(r.subtitle))+'</p><p>'+e(r.details)+'</p><dl><dt>Date</dt><dd>'+fmtDate(r.date)+'</dd><dt>From</dt><dd>'+e(r.source)+'</dd><dt>Type</dt><dd>'+e(r.category)+'</dd></dl>'
 +(r.restricted?'<p class="private">'+icon('lock')+'<span>Selecting this note does not share it. You will be asked for a separate permission.</span></p>':'')
 +'<details><summary>Technical details</summary><dl><dt>FHIR resource</dt><dd>'+e(r.type)+'</dd><dt>Record ID</dt><dd>'+e(r.id)+'</dd></dl></details><button class="btn '+(on?'':'btn-main')+'" data-act="toggle" data-id="'+r.id+'">'+(on?'Remove from selection':'Select to share')+'</button></dialog>';
}
function closeDetail(){detail=null;render();if(opener)document.querySelector('[data-k="'+CSS.escape(opener)+'"]')?.focus({preventScroll:true});opener=null;}

/* Exchange */
async function api(path,opts={}){
 const res=await exchangeFetch(path,{...opts,cache:'no-store',headers:{'Content-Type':'application/json',...(opts.headers||{})}});
 const body=await res.json();if(!res.ok)throw Error(body.error||'Request failed');return body;
}
async function refresh(s){
 const r=await api('/api/shares/'+s.id+'/owner',{headers:{Authorization:'Bearer '+s.owner}});s.state=r.state;s.events=r.events;s.expiresAt=r.expiresAt;return r;
}
async function revoke(s){
 const r=await api('/api/shares/'+s.id+'/revoke',{method:'POST',headers:{Authorization:'Bearer '+s.owner}});s.state=r.state;s.events=r.events;s.secret=null;s.pin=null;observe('Future link access stopped',s.id.slice(0,8)+'…',{exchangeId:s.exchangeId,shareId:s.id,policyVersion:s.policyVersion,action:'revoke-link'});return r;
}
async function withBusy(fn,failed){
 if(busy)return false;
 busy=true;slow=false;error='';render();
 const timer=setTimeout(()=>{slow=true;if(view==='review')render();},4000);
 try{await fn();return true;}
 catch(err){error=failed+' '+(err instanceof TypeError?'The demo server did not answer. Wait a minute and try again, or switch to this browser only.':(err.message||'Try again.'));return false;}
 finally{clearTimeout(timer);busy=false;slow=false;render();if(error)window.scrollTo(0,0);}
}
async function stopRestricted(){for(const s of shares.filter(s=>s.restricted&&isActive(s)))await revoke(s);}
async function create(){
 const done=await withBusy(async()=>{
  const exchangeId=token().slice(0,16),decisionTime=isoNow(),decision=evaluateSelection(selected,grant);
  const p=createPacket(selected,grant,{recipient,identity,createdAt:decisionTime,policyVersion:version,exchangeId});
  observe('Disclosure evaluated','Policy v'+version+' · '+decision.permitted.length+' permitted, '+decision.withheld.length+' withheld',{exchangeId,decisionTime,policyVersion:version,recipient,purpose:'care-coordination-synthetic',requestedIds:[...selected],permittedIds:decision.permitted.map(r=>r.id),withheldIds:decision.withheld.map(r=>r.id),reason:decision.withheld.length?'Separate grant absent':'Configured permissions satisfied'});
  const secret=token(),pin=generateCode(),owner=token(),envelope=await encryptPacket(p,secret,pin);
  const made=await api('/api/shares',{method:'POST',body:JSON.stringify({...envelope,ownerToken:owner,ttlMinutes:ttl})});
  const s={...made,secret,pin,owner,state:'active',exchangeId,policyVersion:version,recipient,count:p.records.length,titles:p.records.map(r=>r.title),restricted:p.records.some(x=>x.id==='restricted-S'),events:[]};
  shares.unshift(s);currentId=s.id;qrError=false;
  observe('Encrypted snapshot created',s.id.slice(0,8)+'… · '+ttl+' minutes',{exchangeId,shareId:s.id,policyVersion:version,action:'publish-encrypted-snapshot',expiresAt:s.expiresAt});
 },'The link was not created.');
 if(done){go('ready');announce('Your link is ready. Give the passcode separately.');}
}
async function copy(text,message){
 try{await navigator.clipboard.writeText(text);confirmAction(message);}
 catch{error='This browser blocked copying. Open “See what they see” and copy the address from there.';render();}
}
function startSharing(){go(selected.size?'review':'share');}

app.addEventListener('click',async event=>{
 if(event.target.nodeName==='DIALOG'){closeDetail();return;}
 const btn=event.target.closest('[data-act]');if(!btn)return;
 const a=btn.dataset.act,s=shares.find(x=>x.id===btn.dataset.id);
 if(busy&&!['go','detail','close'].includes(a))return;
 if(a==='open-demo'){if(!demoOpened){demoOpened=true;observe('Workspace opened','Fictional chart; no SMART data uploaded');}go('overview');}
 else if(a==='go')btn.dataset.view==='share'&&btn.classList.contains('tab')?startSharing():go(btn.dataset.view);
 else if(a==='start')startSharing();
 else if(a==='again'){selected.clear();go('share');}
 else if(a==='open-share'){currentId=s.id;qrError=false;go('ready');}
 else if(a==='filter'){category=btn.dataset.cat;render();}
 else if(a==='reset-search'){category='All';search='';render();}
 else if(a==='clear'){selected.clear();render();announce('Selection cleared');}
 else if(a==='example'){selected=new Set(['routine-R','restricted-S']);go('review');}
 else if(a==='toggle'){pick(btn.dataset.id,!selected.has(btn.dataset.id));closeDetail();}
 else if(a==='detail'){opener=btn.dataset.k;detail=btn.dataset.id;render();}
 else if(a==='close')closeDetail();
 else if(a==='grant')await withBusy(async()=>{
  if(!grant){grant=true;version++;observe('Separate consent granted','Policy v'+version+' · one restricted synthetic record',{policyVersion:version,recipient,effectiveAt:isoNow(),recordId:'restricted-S',decision:'grant'});}
  else{await stopRestricted();grant=false;version++;observe('Separate consent withdrawn','Policy v'+version+' · future restricted disclosure withheld',{policyVersion:version,recipient,effectiveAt:isoNow(),recordId:'restricted-S',decision:'withdraw'});}
  announce(grant?'The private note will be shared':'The private note stays with you');
 },'Your permission was not changed.');
 else if(a==='create')await create();
 else if(a==='copy'&&s?.secret)await copy(shareLink(s),'Link copied');
 else if(a==='copy-pin'&&s?.pin)await copy(s.pin,'Passcode copied');
 else if(a==='stop'&&s){if(await withBusy(()=>revoke(s),'The link was not stopped.'))confirmAction('Link stopped');}
 else if(a==='refresh-all'){if(await withBusy(()=>Promise.all(shares.map(refresh)),'Activity was not updated.'))confirmAction('Activity is up to date');}
 else if(a==='export'){
  const data={synthetic:true,policyEvents:audit,transport:demoMode?'browser-local simulation':'node-server',serverEvents:shares.map(({id,exchangeId,policyVersion,recipient,state,events})=>({id,exchangeId,policyVersion,recipient,state,events}))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='PatientShare-synthetic-activity.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);confirmAction('Log downloaded');
 }
});
function pick(id,on){if(!RECORDS.some(r=>r.id===id))return;if(on)selected.add(id);else selected.delete(id);announce(plural(selected.size,'record')+' selected');}
app.addEventListener('input',event=>{
 if(event.target.id!=='search')return;
 search=event.target.value;const pos=event.target.selectionStart;render();
 try{document.querySelector('#search').setSelectionRange(pos,pos);}catch{}
});
app.addEventListener('change',async event=>{
 const t=event.target;
 if(t.dataset.pick){pick(t.dataset.pick,t.checked);render();return;}
 if(busy)return;
 if(t.id==='recipient'&&t.value!==recipient){const next=t.value;await withBusy(async()=>{await stopRestricted();recipient=next;grant=false;version++;observe('Recipient changed','New context requires separate authorization · policy v'+version,{recipient:next,policyVersion:version});},'The recipient was not changed.');}
 else if(t.id==='identity'){identity=t.checked;render();}
 else if(t.name==='ttl'){ttl=Number(t.value);render();}
});
/* Countdown: update the numbers in place, and redraw once when a link ends. */
setInterval(()=>{
 document.querySelectorAll('[data-ends]').forEach(el=>{el.textContent=timeLeft(Number(el.dataset.ends));});
 if(activeShares().length!==drawnActive&&!busy&&!detail)render();
},1000);
view=allowed(location.hash.slice(1));
if(view==='welcome'&&location.hash&&location.hash!=='#welcome')history.replaceState(null,'',location.pathname+location.search);
render();
