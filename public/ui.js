// Shared presentation helpers. Words and formatting only: no policy, encryption or transport logic.
export const VERSION='2.1';
export const e=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const PATHS={
 mark:'<path d="M6 3h12v18H6Z"/><path d="M9.5 8h5M6 14h1.5M10 14h1.2M13 14h1.2M16.5 14H18"/>',
 shield:'<path d="M12 3 20 6v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m9 12 2 2 4-5"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
 chevron:'<path d="m9 6 6 6-6 6"/>',
 home:'<path d="M4 11 12 4l8 7v9H4Z"/><path d="M10 20v-6h4v6"/>',
 records:'<path d="M6 3h9l4 4v14H6Z"/><path d="M9.5 11h6m-6 4h6"/>',
 share:'<path d="M12 15V4m-4 4 4-4 4 4M5 13v7h14v-7"/>',
 link:'<path d="M10 14 14 10M8 12l-2 2a3.5 3.5 0 0 0 5 5l2-2m3-5 2-2a3.5 3.5 0 0 0-5-5l-2 2"/>',
 pulse:'<path d="M3 12h4l3-6 4 12 3-6h4"/>',
 pill:'<path d="M6.3 17.7a5 5 0 0 1 0-7.1l4.3-4.3a5 5 0 0 1 7.1 7.1l-4.3 4.3a5 5 0 0 1-7.1 0ZM8.5 8.5l7 7"/>',
 visit:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-12 4h3m2 0h3"/>',
 activity:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
 lock:'<rect x="5.5" y="11" width="13" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
 check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 search:'<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4.5 4.5"/>',
 alert:'<path d="M12 4 21 20H3Z"/><path d="M12 10v4.5m0 2.7v.1"/>'
};
export const icon=name=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+PATHS[name]+'</svg>';
export const iconNames=Object.keys(PATHS);
export const plural=(n,word)=>n+' '+word+(n===1?'':'s');
export const fmtDate=iso=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));
export const fmtMonth=iso=>new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));
export const fmtTime=x=>new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'}).format(new Date(x));
export function timeLeft(expiresAt,now=Date.now()){
 const s=Math.max(0,Math.ceil((expiresAt-now)/1000));
 return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
/** Tighten spacing in displayed values. The underlying record is never changed. */
export const tidy=v=>String(v??'').replace(/ %/g,'%').replace(/(\d) \/ (\d)/g,'$1/$2');
export const newestFirst=list=>[...list].sort((a,b)=>b.date.localeCompare(a.date));
export function groupByMonth(list){
 const groups=[];
 for(const r of newestFirst(list)){const month=fmtMonth(r.date);if(groups.at(-1)?.month!==month)groups.push({month,records:[]});groups.at(-1).records.push(r);}
 return groups;
}
/** Plain-language wording for the activity page. The exported evidence keeps its original event names. */
export function describeEvent(ev,share){
 const who=share?.recipient||ev.recipient||'';
 switch(ev.kind){
  case 'Workspace opened':return {title:'You opened PatientShare',detail:''};
  case 'Disclosure evaluated':return {title:'Records checked before sharing',detail:(ev.permittedIds?.length??0)+' included, '+(ev.withheldIds?.length??0)+' kept private'};
  case 'Encrypted snapshot created':return {title:'You created a secure link',detail:who&&'For '+who};
  case 'Separate consent granted':return {title:'You allowed the private note',detail:who&&'For '+who};
  case 'Separate consent withdrawn':return {title:'You stopped allowing the private note',detail:'It stays with you from now on'};
  case 'Future link access stopped':return {title:'You stopped a link',detail:who&&'For '+who};
  case 'Recipient changed':return {title:'You changed the recipient',detail:'The private note needs your permission again'};
  case 'ciphertext_retrieved':return {title:'Your link was used to download the records',detail:who&&'Link for '+who};
  case 'access_blocked':return {title:'Blocked: someone tried a link that had ended',detail:who&&'Link for '+who};
  case 'expired':return {title:'A link reached its time limit',detail:who&&'For '+who};
  default:return {title:String(ev.kind).replaceAll('_',' '),detail:''};
 }
}
/** One timeline, newest first. The server repeats "created" and "revoked", which the patient's own actions already show. */
export function timeline(audit,shares){
 const byId=new Map(shares.map(s=>[s.id,s]));
 const own=audit.map(ev=>({...ev,at:new Date(ev.at).getTime(),share:byId.get(ev.shareId)}));
 const seen=shares.flatMap(s=>(s.events||[]).filter(ev=>!['created','revoked'].includes(ev.kind)).map(ev=>({...ev,at:new Date(ev.at).getTime(),shareId:s.id,share:s,fromLink:true})));
 return [...own,...seen].map((ev,i)=>[ev,i]).sort((a,b)=>b[0].at-a[0].at||a[1]-b[1]).map(([ev])=>({at:ev.at,shareId:ev.shareId||'',policyVersion:ev.policyVersion,exchangeId:ev.exchangeId||ev.share?.exchangeId||'',fromLink:!!ev.fromLink,...describeEvent(ev,ev.share)}));
}
