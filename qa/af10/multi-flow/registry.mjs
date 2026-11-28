// AF-10 incremental laboratory component. In-process only; no production activation.
import {createHash} from 'node:crypto';
import {createLocalOAuthBroker} from './broker.mjs';
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const digest=s=>createHash('sha256').update(s).digest('hex');
const reject=()=>new Error('OAuth transaction rejected');
export function createLabRegistry({factory,termsVersion,enabled=false,captchaConfigured=true,now=Date.now,ttl=600000,capacity=32}) {
 if(typeof factory!=='function'||!termsVersion||!Number.isInteger(capacity)||capacity<1||capacity>128||!Number.isInteger(ttl)||ttl<1000||ttl>600000)throw reject();
 const byBrowser=new Map(),byId=new Map();
 let stopping=false;
 const live=e=>now()<e.deadline;
 const forget=e=>{if(byBrowser.get(e.browser)===e)byBrowser.delete(e.browser);if(byId.get(e.id)===e)byId.delete(e.id)};
 async function close(e){
  if(e.busy)return false;
  e.busy=true;e.phase='cleanup';
  try{await e.broker?.close();forget(e);return true}catch{return false}finally{e.busy=false}
 }
 async function sweep(){let retained=0;for(const e of [...byBrowser.values()])if(!live(e)||e.phase==='cleanup'||stopping){if(!await close(e))retained++}return {retained,active:byBrowser.size}}
 function lookup(browser,id){if(!key(browser))throw reject();const e=byBrowser.get(digest(browser));if(!e||e.busy||!live(e)||stopping||(id!==undefined&&e.id!==id))throw reject();return e}
 return {
  async begin({accepted,version,browser,tab}) {
   if(stopping||enabled!==true||captchaConfigured!==false||accepted!==true||version!==termsVersion||!key(browser)||!key(tab))throw reject();
   const b=digest(browser);
   if(byBrowser.has(b)||byBrowser.size>=capacity)throw reject();
   // Reserve synchronously before any await; failed cleanup remains counted.
   const e={browser:b,id:null,deadline:now()+ttl,phase:'starting',busy:true,broker:null};byBrowser.set(b,e);
   try{const f=await factory();if(stopping||!live(e))throw reject();e.broker=createLocalOAuthBroker({adapter:f.adapter,expectedEmail:f.expectedEmail,termsVersion,enabled,captchaConfigured,now,ttl:Math.max(1000,e.deadline-now())});const r=await e.broker.begin({accepted,version,browser,tab});if(stopping||!live(e)||byId.has(r.id))throw reject();e.id=r.id;e.phase='pending';byId.set(r.id,e);return r}
   catch{e.busy=false;await close(e);throw reject()}finally{e.busy=false}
  },
  async complete({browser,code}){const e=lookup(browser);if(e.phase!=='pending')throw reject();e.busy=true;e.phase='exchanging';try{await e.broker.complete({id:e.id,browser,code});if(stopping||!live(e))throw reject();e.phase='ready';return {ready:true}}catch{e.busy=false;await close(e);throw reject()}finally{e.busy=false}},
  take({id,browser,tab}){const e=lookup(browser,id);if(e.phase!=='ready')throw reject();const r=e.broker.take({id,browser,tab});forget(e);return r},
  sweep,
  async shutdown(){stopping=true;return sweep()},
  count(){return byBrowser.size}
 };
}
