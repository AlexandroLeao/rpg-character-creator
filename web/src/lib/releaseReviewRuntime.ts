import { releaseReviewGate } from './oauthReviewGate'
import { createReleaseBrokerClient, withReviewBeginLock, PUBLIC_TERMS_VERSION, PUBLIC_WEB_ORIGIN, PUBLIC_SUPABASE_ORIGIN } from './oauthReleaseClient'
const publicRequested=()=>import.meta.env.VITE_AF10_PUBLIC_RELEASE==='true'
const reviewRequested=()=>import.meta.env.VITE_AF10_RELEASE_REVIEW==='true'
export const releaseReviewRequested=()=>publicRequested()||reviewRequested()
export function releaseReviewEnabled(){
 const publicMode=publicRequested(),origin=window.location.origin,supabaseOrigin=import.meta.env.VITE_SUPABASE_URL
 if(publicMode&&reviewRequested())return false
 if(publicMode){if(origin!==PUBLIC_WEB_ORIGIN||supabaseOrigin!==PUBLIC_SUPABASE_ORIGIN||import.meta.env.VITE_AF10_PUBLIC_TERMS_VERSION!==PUBLIC_TERMS_VERSION)return false}
 else if(origin===PUBLIC_WEB_ORIGIN||supabaseOrigin===PUBLIC_SUPABASE_ORIGIN)return false
 return releaseReviewGate({requested:publicMode?'true':import.meta.env.VITE_AF10_RELEASE_REVIEW,origin,expectedOrigin:publicMode?PUBLIC_WEB_ORIGIN:import.meta.env.VITE_AF10_REVIEW_ORIGIN,supabaseOrigin,siteKey:import.meta.env.VITE_AF10_OAUTH_CAPTCHA_SITE_KEY})
}
let clientPromise:Promise<ReturnType<typeof createReleaseBrokerClient>>|null=null
async function client(){
 if(!releaseReviewEnabled())throw Error('OAuth review unavailable')
 clientPromise??=import('./supabase').then(({supabase})=>createReleaseBrokerClient({auth:supabase.auth,reviewOnly:!publicRequested(),...(publicRequested()?{publicTermsVersion:PUBLIC_TERMS_VERSION}:{}),enabled:true,captchaConfigured:true,origin:window.location.origin,storage:window.sessionStorage,request:window.fetch.bind(window),random:()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}))
 return clientPromise
}
export async function startReleaseReview(accepted:boolean,token:string){await withReviewBeginLock(navigator.locks,async()=>{const c=await client();window.location.assign(await c.begin(accepted,token))})}
export async function finishReleaseReview(){const c=await client();return c.finish(window.location.href)}
export function leaveReleaseReview(){window.location.replace('/')}
