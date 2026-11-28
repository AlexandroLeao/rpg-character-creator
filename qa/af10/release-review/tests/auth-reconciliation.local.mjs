// Real disposable local Auth mechanism only: password sessions, NOT Google OAuth.
// No secrets printed; no provider traffic. Caller must verify isolated stack and private env file.
import {createClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {singleRefreshFetch} from './oauthReleaseProvider.js';
const origin='http://127.0.0.1:54321';
const env=Object.fromEntries(readFileSync(process.argv[2],'utf8').split('\n').filter(s=>/^[A-Z_]+=/.test(s)).map(s=>{const i=s.indexOf('=');return [s.slice(0,i),s.slice(i+1).replace(/^"|"$/g,'')]}));
assert.equal(env.API_URL,origin);
const pub=env.ANON_KEY||env.PUBLISHABLE_KEY,service=env.SERVICE_ROLE_KEY||env.SECRET_KEY;assert.ok(pub&&service&&pub!==service);
const local=async(input,init)=>{const req=new Request(input,init);assert.equal(new URL(req.url).origin,origin);return fetch(req,{redirect:'error',signal:AbortSignal.timeout(15000)})};
const client=k=>createClient(origin,k,{global:{fetch:singleRefreshFetch(local)},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const admin=client(service);let uid,stage='setup',failed=false;
const claims=s=>JSON.parse(Buffer.from(s.access_token.split('.')[1],'base64url').toString());
const rpc=async(n,args={})=>{const r=await admin.rpc(n,args);assert.ok(!r.error);return r.data};
const absent=(user,session)=>rpc('af10_release_session_absent',{p_user_id:user,p_session_id:session});
try {
 const email=`af10-local-${randomUUID()}@example.invalid`,password=`LabOnly-${randomUUID()}-Aa1!`;
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true});uid=created.data?.user?.id;assert.ok(!created.error&&uid);
 stage='two isolated sessions';const a=client(pub),b=client(pub);
 const log=async c=>{const r=await c.auth.signInWithPassword({email,password});assert.ok(!r.error&&r.data.session);return r.data.session};
 const sa=await log(a),sb=await log(b),ca=claims(sa),cb=claims(sb);assert.equal(ca.sub,uid);assert.equal(cb.sub,uid);assert.notEqual(ca.session_id,cb.session_id);
 assert.equal(await absent(uid,ca.session_id),false);assert.equal(await absent(randomUUID(),ca.session_id),false);
 assert.ok((await a.rpc('af10_release_session_absent',{p_user_id:uid,p_session_id:ca.session_id})).error);
 console.log('Two real password sessions and exact absence privilege: PASS');
 stage='refresh';const c=client(pub);const r=await c.auth.refreshSession({refresh_token:sa.refresh_token});assert.ok(!r.error&&r.data.session);const rotated=r.data.session,cr=claims(rotated);assert.equal(cr.sub,uid);assert.equal(cr.session_id,ca.session_id);assert.notEqual(rotated.refresh_token,sa.refresh_token);const user=await c.auth.getUser(rotated.access_token);assert.ok(!user.error&&user.data.user.id===uid);console.log('Real local refresh preserves exact user/session and rotates token: PASS');
 stage='exact logout';assert.equal(await rpc('af10_release_revoke_admission',{p_user_id:uid,p_session_id:ca.session_id}),true);const done=await c.auth.admin.signOut(rotated.access_token,'local');assert.ok(!done.error);assert.equal(await absent(uid,ca.session_id),true);assert.equal(await absent(uid,cb.session_id),false);const other=await b.auth.getUser(sb.access_token);assert.ok(!other.error&&other.data.user.id===uid);console.log('Real local logout removes only target session; second session preserved: PASS');
 stage='cleanup';
}catch{failed=true;console.error('STOP: Auth reconciliation local mechanism at '+stage+'; private responses withheld')}
finally{if(uid){try{const d=await admin.auth.admin.deleteUser(uid);if(d.error)failed=true}catch{failed=true}}if(failed)process.exitCode=1}
