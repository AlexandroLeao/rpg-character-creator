import { exactHttpsOrigin, releaseSupabaseOrigin } from './oauthReleaseProfile.js'
/** A separate review-only server, never selected by the regular server entrypoint. */
export function reviewServerConfig(env:Record<string,string|undefined>){
 if(env.AF10_RELEASE_REVIEW_ONLY!=='true')throw Error('OAuth review configuration rejected')
 const need=(name:string)=>{const value=env[name];if(!value||value!==value.trim())throw Error('OAuth review configuration rejected');return value}
 const webOrigin=exactHttpsOrigin(need('AF10_REVIEW_WEB_ORIGIN')).origin,backendOrigin=exactHttpsOrigin(need('AF10_REVIEW_BACKEND_ORIGIN')).origin,supabaseOrigin=releaseSupabaseOrigin(need('SUPABASE_URL')).origin
 // Explicit allowlist of the independently chosen isolated project; no inferred production project.
 if(supabaseOrigin!==releaseSupabaseOrigin(need('AF10_REVIEW_SUPABASE_ORIGIN')).origin || new Set([webOrigin,backendOrigin,supabaseOrigin]).size!==3)throw Error('OAuth review configuration rejected')
 const publishableKey=need('SUPABASE_PUBLISHABLE_KEY'),serviceKey=need('SUPABASE_SECRET_KEY'),captchaSecret=need('AF10_OAUTH_CAPTCHA_SECRET'),encryptionKey=need('AF10_FLOW_ENCRYPTION_KEY'),clientId=need('AF10_GOOGLE_CLIENT_ID')
 if(publishableKey===serviceKey||!/^[A-Za-z0-9_-]{43}$/.test(encryptionKey)||/^[123]x0{10}/.test(captchaSecret)||!/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))throw Error('OAuth review configuration rejected')
 return {enabled:true,reviewOnly:true as const,webOrigin,backendOrigin,supabaseOrigin,publishableKey,serviceKey,captchaSecret,encryptionKey,clientId}
}
