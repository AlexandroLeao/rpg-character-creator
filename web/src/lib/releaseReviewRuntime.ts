import { releaseReviewGate } from './oauthReviewGate'
import { createReleaseBrokerClient, withReviewBeginLock } from './oauthReleaseClient'
export const releaseReviewRequested=()=>import.meta.env.VITE_AF10_RELEASE_REVIEW==='true'
export function releaseReviewEnabled(){return releaseReviewGate({requested:import.meta.env.VITE_AF10_RELEASE_REVIEW,origin:window.location.origin,expectedOrigin:import.meta.env.VITE_AF10_REVIEW_ORIGIN,supabaseOrigin:import.meta.env.VITE_SUPABASE_URL,siteKey:import.meta.env.VITE_AF10_OAUTH_CAPTCHA_SITE_KEY})}
let clientPromise:Promise<ReturnType<typeof createReleaseBrokerClient>>|null=null
async function client(){
 if(!releaseReviewEnabled())throw Error('OAuth review unavailable')
 clientPromise??=import('./supabase').then(({supabase})=>createReleaseBrokerClient({auth:supabase.auth,reviewOnly:true,enabled:true,captchaConfigured:true,origin:window.location.origin,storage:window.sessionStorage,request:window.fetch.bind(window),random:()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}))
 return clientPromise
}
export async function startReleaseReview(accepted:boolean,token:string){await withReviewBeginLock(navigator.locks,async()=>{const c=await client();window.location.assign(await c.begin(accepted,token))})}
export async function finishReleaseReview(){const c=await client();return c.finish(window.location.href)}
export function leaveReleaseReview(){window.location.replace('/')}
