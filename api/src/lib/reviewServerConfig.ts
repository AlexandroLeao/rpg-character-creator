import { exactHttpsOrigin, releaseSupabaseOrigin, PUBLIC_TERMS_VERSION, PUBLIC_WEB_ORIGIN, PUBLIC_BACKEND_ORIGIN, PUBLIC_SUPABASE_ORIGIN } from './oauthReleaseProfile.js'
/** A separate review-only server, never selected by the regular server entrypoint. */
function parseConfig(env:Record<string,string|undefined>,mode:'review'|'public'){
 const reject=(field:string):never=>{console.error('[oauth-config] config_check_failed',field);throw Error('OAuth review configuration rejected')}
 if(mode==='review'&&(env.AF10_RELEASE_REVIEW_ONLY!=='true'||env.AF10_PUBLIC_RELEASE==='true'))reject('AF10_RELEASE_REVIEW_ONLY')
 if(mode==='public'&&(env.AF10_PUBLIC_RELEASE!=='true'||env.AF10_RELEASE_REVIEW_ONLY==='true'||env.AF10_PUBLIC_TERMS_VERSION!==PUBLIC_TERMS_VERSION||!['true','false'].includes(env.AF10_PUBLIC_ACCEPT_NEW_STARTS??'')))reject('AF10_PUBLIC_RELEASE')
 const need=(name:string)=>{const value=env[name];if(!value||value!==value.trim())return reject(name);return value}
 const origin=(name:string,parse:(raw:string)=>URL)=>{const value=need(name);try{return parse(value).origin}catch{return reject(name)}}
 const prefix=mode==='review'?'AF10_REVIEW':'AF10_PUBLIC'
 const webOrigin=origin(prefix+'_WEB_ORIGIN',exactHttpsOrigin),backendOrigin=origin(prefix+'_BACKEND_ORIGIN',exactHttpsOrigin),supabaseOrigin=origin('SUPABASE_URL',releaseSupabaseOrigin)
 // Explicit allowlist of the independently chosen isolated project; no inferred production project.
 if(supabaseOrigin!==origin(prefix+'_SUPABASE_ORIGIN',releaseSupabaseOrigin)||new Set([webOrigin,backendOrigin,supabaseOrigin]).size!==3)reject('ORIGIN_MISMATCH')
 if(mode==='public'&&(webOrigin!==PUBLIC_WEB_ORIGIN||backendOrigin!==PUBLIC_BACKEND_ORIGIN||supabaseOrigin!==PUBLIC_SUPABASE_ORIGIN))reject('PUBLIC_ORIGIN_MISMATCH')
 if(mode==='review'&&[webOrigin,backendOrigin,supabaseOrigin].some(value=>[PUBLIC_WEB_ORIGIN,PUBLIC_BACKEND_ORIGIN,PUBLIC_SUPABASE_ORIGIN].some(publicOrigin=>publicOrigin===value)))reject('REVIEW_ORIGIN_IS_PUBLIC')
 const publishableKey=need('SUPABASE_PUBLISHABLE_KEY'),serviceKey=need('SUPABASE_SECRET_KEY'),captchaSecret=need('AF10_OAUTH_CAPTCHA_SECRET'),encryptionKey=need('AF10_FLOW_ENCRYPTION_KEY'),clientId=need('AF10_GOOGLE_CLIENT_ID')
 if(publishableKey===serviceKey)reject('SUPABASE_KEYS_EQUAL')
 if(!/^[A-Za-z0-9_-]{43}$/.test(encryptionKey))reject('AF10_FLOW_ENCRYPTION_KEY')
 // Same canonical 32-byte base64url constraint as createOAuthFlowCipher.
 if(!/[AEIMQUYcgkosw048]$/.test(encryptionKey))reject('AF10_FLOW_ENCRYPTION_KEY')
 if(/^[123]x0{10}/.test(captchaSecret))reject('AF10_OAUTH_CAPTCHA_SECRET')
 if(!/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))reject('AF10_GOOGLE_CLIENT_ID')
 return {enabled:true,webOrigin,backendOrigin,supabaseOrigin,publishableKey,serviceKey,captchaSecret,encryptionKey,clientId}
}

export function reviewServerConfig(env:Record<string,string|undefined>){return {...parseConfig(env,'review'),reviewOnly:true as const}}
export function publicServerConfig(env:Record<string,string|undefined>){return {...parseConfig(env,'public'),publicRelease:true as const,termsVersion:PUBLIC_TERMS_VERSION,acceptNewStarts:env.AF10_PUBLIC_ACCEPT_NEW_STARTS==='true'}}
