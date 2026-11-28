import test from 'node:test';import assert from 'node:assert/strict';import {randomBytes} from 'node:crypto';import {createOAuthFlowCipher} from './oauthFlowCipher.js';
const key=()=>randomBytes(32).toString('base64url'),id=key(),secret=key(),c=createOAuthFlowCipher(secret),value={verifier:'synthetic-verifier',session:{access_token:'synthetic-token'}};
test('encrypted payload survives independent server instance',()=>{const sealed=c.seal(id,value);assert.deepEqual(createOAuthFlowCipher(secret).open(id,sealed),value);assert.ok(!sealed.includes('synthetic'));});
test('fresh nonce for each encryption',()=>assert.notEqual(c.seal(id,value),c.seal(id,value)));
test('ciphertext cannot move to another flow',()=>assert.throws(()=>c.open(key(),c.seal(id,value)),/state unavailable/));
test('wrong encryption key rejected',()=>assert.throws(()=>createOAuthFlowCipher(key()).open(id,c.seal(id,value)),/state unavailable/));
test('tampering nonce, ciphertext, tag and version rejected',()=>{const s=c.seal(id,value).split('.');for(let i=0;i<4;i++){const a=[...s];a[i]=(a[i][0]==='A'?'B':'A')+a[i].slice(1);assert.throws(()=>c.open(id,a.join('.')),/state unavailable/)}});
test('invalid key and flow id rejected',()=>{for(const s of ['', 'x','a'.repeat(44),secret+'='])assert.throws(()=>createOAuthFlowCipher(s));assert.throws(()=>c.seal('other',value));});
test('oversized, nonobject and malformed envelopes fail closed',()=>{for(const v of [null,[],{v:'x'.repeat(17000)}])assert.throws(()=>c.seal(id,v));for(const s of ['v1.bad','x'.repeat(25000),'v1.!.a.b'])assert.throws(()=>c.open(id,s))});
