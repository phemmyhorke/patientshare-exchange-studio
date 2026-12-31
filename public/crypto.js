const enc=new TextEncoder(), dec=new TextDecoder();
export const toB64=bytes=>{let s='';for(const x of new Uint8Array(bytes))s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
export const fromB64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
export const token=()=>toB64(crypto.getRandomValues(new Uint8Array(32)));
export function generateCode(){const a=new Uint32Array(1);const limit=2**32-((2**32)%1000000);do{crypto.getRandomValues(a);}while(a[0]>=limit);return String(a[0]%1000000).padStart(6,'0');}
async function key(secret,pin,salt){
 if(!/^[A-Za-z0-9_-]{43}$/.test(secret)||!/^\d{6}$/.test(pin))throw Error('Invalid link or access code');
 const material=await crypto.subtle.importKey('raw',enc.encode(secret+':'+pin),{name:'PBKDF2'},false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:210000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptPacket(packet,secret,pin){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const k=await key(secret,pin,salt);const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('PatientShare-Exchange-v1')},k,enc.encode(JSON.stringify(packet)));
 return {salt:toB64(salt),iv:toB64(iv),ciphertext:toB64(data)};
}
export async function decryptPacket(envelope,secret,pin){
 const salt=fromB64(envelope.salt),iv=fromB64(envelope.iv);
 const k=await key(secret,pin,salt);const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode('PatientShare-Exchange-v1')},k,fromB64(envelope.ciphertext));return JSON.parse(dec.decode(plain));
}
