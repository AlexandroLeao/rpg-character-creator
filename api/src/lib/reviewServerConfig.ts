import { exactHttpsOrigin, releaseSupabaseOrigin } from './oauthReleaseProfile.js'
/** A separate review-only server, never selected by the regular server entrypoint. */
export function reviewServerConfig(env:Record<string,string|undefined>){
 const reject=(field:string):never=>{console.error('[oauth-review] config_check_failed',field);throw Error('OAuth review configuration rejected')}
 if(env.AF10_RELEASE_REVIEW_ONLY!=='true')reject('AF10_RELEASE_REVIEW_ONLY')
 const need=(name:string)=>{const value=env[name];if(!value||value!==value.trim())return reject(name);return value}
 const origin=(name:string,parse:(raw:string)=>URL)=>{const value=need(name);try{return parse(value).origin}catch{return reject(name)}}
 const webOrigin=origin('AF10_REVIEW_WEB_ORIGIN',exactHttpsOrigin),backendOrigin=origin('AF10_REVIEW_BACKEND_ORIGIN',exactHttpsOrigin),supabaseOrigin=origin('SUPABASE_URL',releaseSupabaseOrigin)
 // Explicit allowlist of the independently chosen isolated project; no inferred production project.
 if(supabaseOrigin!==origin('AF10_REVIEW_SUPABASE_ORIGIN',releaseSupabaseOrigin)||new Set([webOrigin,backendOrigin,supabaseOrigin]).size!==3)reject('ORIGIN_MISMATCH')
 const publishableKey=need('SUPABASE_PUBLISHABLE_KEY'),serviceKey=need('SUPABASE_SECRET_KEY'),captchaSecret=need('AF10_OAUTH_CAPTCHA_SECRET'),encryptionKey=need('AF10_FLOW_ENCRYPTION_KEY'),clientId=need('AF10_GOOGLE_CLIENT_ID')
 if(publishableKey===serviceKey)reject('SUPABASE_KEYS_EQUAL')
 if(!/^[A-Za-z0-9_-]{43}$/.test(encryptionKey))reject('AF10_FLOW_ENCRYPTION_KEY')
 // Same canonical 32-byte base64url constraint as createOAuthFlowCipher.
 if(!/[AEIMQUYcgkosw048]$/.test(encryptionKey))reject('AF10_FLOW_ENCRYPTION_KEY')
 if(/^[123]x0{10}/.test(captchaSecret))reject('AF10_OAUTH_CAPTCHA_SECRET')
 if(!/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))reject('AF10_GOOGLE_CLIENT_ID')
 return {enabled:true,reviewOnly:true as const,webOrigin,backendOrigin,supabaseOrigin,publishableKey,serviceKey,captchaSecret,encryptionKey,clientId}
}
