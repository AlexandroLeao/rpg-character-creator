import { createClient } from '@supabase/supabase-js'
import { createOAuthProviderAdapter } from './oauthProviderAdapter.js'
/** Explicit local-only construction, never imported by default app. */
export function createLocalSupabaseOAuthAdapter(o:{supabaseOrigin:string;webOrigin:string;clientId:string;publishableKey:string;serviceKey:string;expectedEmail:string;request?:typeof fetch}) {
 const fetcher=o.request??globalThis.fetch.bind(globalThis)
 const localFetch:typeof fetch=async(input,init)=>{const req=new Request(input,init);if(new URL(req.url).origin!==o.supabaseOrigin)throw new Error('OAuth upstream rejected');return fetcher(req,{redirect:'error',signal:AbortSignal.timeout(15000)})}
 const admin=createClient(o.supabaseOrigin,o.serviceKey,{global:{fetch:localFetch},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 const adapter=createOAuthProviderAdapter({...o,request:fetcher,
  makeClient(storageKey,storage){const c=createClient(o.supabaseOrigin,o.publishableKey,{global:{fetch:localFetch},auth:{flowType:'pkce',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false,storageKey,storage}});return {
   authorize:()=>c.auth.signInWithOAuth({provider:'google',options:{redirectTo:o.webOrigin+'/af10/callback',scopes:'openid email profile',skipBrowserRedirect:true,queryParams:{prompt:'select_account',access_type:'online'}}}),
   exchange:(code,flowId)=>c.auth.exchangeCodeForSession(code,{flowId}),getUser:token=>c.auth.getUser(token),signOut:token=>c.auth.admin.signOut(token,'local')
  }},
  async record(userId,version){const table='af10_lab_terms_acceptances';let r=await admin.from(table).insert({user_id:userId,terms_version:version}).select('user_id,terms_version,accepted_at').single();if(r.error?.code==='23505')r=await admin.from(table).select('user_id,terms_version,accepted_at').eq('user_id',userId).eq('terms_version',version).single();if(r.error||!r.data||r.data.user_id!==userId||r.data.terms_version!==version||typeof r.data.accepted_at!=='string'||!Number.isFinite(Date.parse(r.data.accepted_at)))throw new Error('OAuth acknowledgement unavailable');return {userId,termsVersion:version,acceptedAt:r.data.accepted_at}},
  async revokeAdmission(userId,sessionId){const r=await admin.rpc('af10_lab_revoke_admission',{p_user_id:userId,p_session_id:sessionId});return !r.error&&r.data===true}
 });return {adapter,async rpc(name:string,args:Record<string,unknown>){if(!/^af10_lab_flow_[a-z_]+$/.test(name))throw new Error('OAuth RPC rejected');const r=await admin.rpc(name,args);if(r.error)throw new Error('OAuth storage unavailable');return r.data}}
}
