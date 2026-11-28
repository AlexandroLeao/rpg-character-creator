// Local-only experimental contract. No network or HTTP routes in this module.
import {randomBytes, createHash, timingSafeEqual} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest();
const validKey=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const matches=(s,h)=>validKey(s)&&timingSafeEqual(digest(s),h);
const fail=()=>new Error('OAuth transaction rejected');
export function createLocalOAuthBroker({adapter,expectedEmail,termsVersion,now=Date.now,ttl=600000,enabled=false,captchaConfigured=true}){
 if(!expectedEmail||!termsVersion||!Number.isInteger(ttl)||ttl<1000||ttl>600000)throw fail();
 let tx=null;
 const permitted=()=>enabled===true&&captchaConfigured===false;
 const match=(id,browser)=>tx&&id===tx.id&&matches(browser,tx.browser);
 const live=()=>tx&&now()<tx.deadline;
 async function clean(t){
  let ok=true;
  if(t.session&&!t.revoked){try{t.revoked=await adapter.revoke(t.session)===true;if(!t.revoked)ok=false}catch{ok=false}}
  if(t.session&&!t.abandoned){try{t.abandoned=await adapter.abandon(t.session)===true;if(!t.abandoned)ok=false}catch{ok=false}}
  if(t.handle){try{if(await adapter.dispose(t.handle)!==true)ok=false;else t.handle=null}catch{ok=false}}
  if(!ok){t.phase='cleanup-required';throw Error('OAuth transaction cleanup unverified')}
  t.session=null;t.receipt=null;t.phase='closed';
 }
 return {
  async begin({accepted,version,browser,tab}){
   if(!permitted()||accepted!==true||version!==termsVersion||!validKey(browser)||!validKey(tab)||tx)throw fail();
   const t={id:randomBytes(32).toString('base64url'),browser:digest(browser),tab:digest(tab),deadline:now()+ttl,phase:'starting',handle:null,session:null,revoked:false};tx=t;
   try{const r=await adapter.authorize();t.handle=r?.handle;if(!t.handle||typeof r?.location!=='string'||!live())throw fail();t.phase='pending';return {id:t.id,location:r.location}}catch{await clean(t);throw fail()}
  },
  async complete({id,browser,code}){
   if(!match(id,browser)||!live()||tx.phase!=='pending'||typeof code!=='string'||! /^[A-Za-z0-9_-]{1,512}$/.test(code))throw fail();
   const t=tx;t.phase='exchanging';
   try{
    t.session=await adapter.exchange(t.handle,code);const s=t.session;
    if(!s?.access_token||!s.refresh_token||!s.provider_token||!s.user?.id||!Number.isFinite(s.expires_at)||s.expires_at<=now()/1000+30)throw fail();
    const u=await adapter.verify(s.access_token);
    if(!u||u.id!==s.user.id||typeof u.email!=='string'||u.email.toLowerCase()!==expectedEmail.toLowerCase()||!u.email_confirmed_at||!u.identities?.some(i=>i.provider==='google')||!live())throw fail();
    if(await adapter.revoke(s)!==true)throw fail();t.revoked=true;
    const r=await adapter.record({userId:u.id,termsVersion});
    if(r?.userId!==u.id||r.termsVersion!==termsVersion||!Number.isFinite(Date.parse(r.acceptedAt))||!live())throw fail();
    if(await adapter.dispose(t.handle)!==true)throw fail();t.handle=null;
    t.receipt={userId:u.id,termsVersion,acceptedAt:r.acceptedAt,consentRecorded:true,providerRevoked:true};t.phase='ready';return {ready:true};
   }catch{await clean(t);throw fail()}
  },
  take({id,browser,tab}){
   if(!match(id,browser)||!live()||tx.phase!=='ready'||!matches(tab,tx.tab)||tx.session.expires_at<=now()/1000+30)throw fail();
   const s=tx.session,r=tx.receipt;tx.session=null;tx.receipt=null;tx.phase='closed';return {access_token:s.access_token,refresh_token:s.refresh_token,receipt:r};
  },
  async close(){if(!tx||tx.phase==='closed')return;if(['starting','exchanging'].includes(tx.phase))throw Error('OAuth transaction still in progress');await clean(tx)}
 };
}
