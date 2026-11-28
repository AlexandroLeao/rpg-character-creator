import test from 'node:test';
import assert from 'node:assert/strict';
import {createOAuthCaptchaVerifier} from './oauthCaptcha.js';
const config={secret:'synthetic-only',hostname:'adventure.example.com'};
const good={success:true,hostname:config.hostname,action:'adventure-google-oauth'};
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
const make=(x)=>createOAuthCaptchaVerifier(config,async()=>json(x));
test('exact hostname/action and fixed HTTPS endpoint; secrets only in POST body',async()=>{
 let calls=0;const verify=createOAuthCaptchaVerifier(config,async(url,opts)=>{calls++;assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');assert.equal(opts.method,'POST');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.body.get('secret'),config.secret);assert.equal(opts.body.get('response'),'synthetic-token');assert.ok(opts.signal instanceof AbortSignal);return json(good)});assert.equal(await verify('synthetic-token'),'verified');assert.equal(calls,1);
});
test('invalid input never contacts provider',async()=>{let n=0;const v=createOAuthCaptchaVerifier(config,async()=>{n++;return json(good)});for(const token of [null,{},'', ' ', 'a b','x'.repeat(2049)])assert.equal(await v(token),'rejected');assert.equal(n,0)});
test('missing or invalid server config fails closed',()=>{for(const c of [{...config,secret:''},{...config,hostname:'*.example.com'},{...config,hostname:'https://example.com'},{...config,hostname:'example.com:443'},{...config,hostname:'bad..example.com'}])assert.throws(()=>createOAuthCaptchaVerifier(c),/configuration invalid/)});
test('wrong host and wrong action denied',async()=>{for(const x of [{...good,hostname:'other.example.com'},{...good,action:'login'},{...good,action:undefined},{...good,hostname:undefined}])assert.equal(await make(x)('token'),'rejected')});
test('provider rejects expired or duplicate tokens',async()=>{assert.equal(await make({success:false,'error-codes':['timeout-or-duplicate']})('token'),'rejected')});
test('malformed or unexpected provider result fails closed',async()=>{for(const x of [null,[],{}, {success:'true'}])assert.equal(await make(x)('token'),'unavailable');assert.equal(await createOAuthCaptchaVerifier(config,async()=>new Response('bad JSON'))('token'),'unavailable')});
test('provider failure fails closed',async()=>{for(const status of [429,500,503])assert.equal(await createOAuthCaptchaVerifier(config,async()=>json(good,status))('token'),'unavailable');assert.equal(await createOAuthCaptchaVerifier(config,async()=>{throw Error('private upstream')})('token'),'unavailable')});
test('timeout returns only generic unavailable',async()=>{const verify=createOAuthCaptchaVerifier(config,async(_u,{signal})=>new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(signal.reason),{once:true});setTimeout(()=>resolve(json(good)),25)}),2);assert.equal(await verify('token'),'unavailable')});
test('successful verification is not cached; next provider rejection remains rejected',async()=>{let n=0;const verify=createOAuthCaptchaVerifier(config,async()=>json(++n===1?good:{success:false}));assert.equal(await verify('same-token'),'verified');assert.equal(await verify('same-token'),'rejected');assert.equal(n,2)});
