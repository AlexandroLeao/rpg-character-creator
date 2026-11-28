// Review-only: explicit opt-in and exact deployment origins. No fallback.
export function releaseReviewGate(o: {requested:unknown;origin:string;expectedOrigin:unknown;supabaseOrigin:unknown;siteKey:unknown}) {
  if (o.requested !== 'true' || typeof o.expectedOrigin !== 'string' || typeof o.supabaseOrigin !== 'string' || typeof o.siteKey !== 'string' || !o.siteKey.trim() || o.siteKey!==o.siteKey.trim() || /^[123]x0{10}/.test(o.siteKey)) return false
  try {
    const web=new URL(o.expectedOrigin), supabase=new URL(o.supabaseOrigin)
    return web.origin===o.expectedOrigin && web.origin===o.origin && web.protocol==='https:' && !web.port && !web.username && !web.password && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(web.hostname) && !/^[0-9.]+$/.test(web.hostname) && supabase.origin===o.supabaseOrigin && supabase.protocol==='https:' && !supabase.port && /^[a-z0-9]{20}\.supabase\.co$/.test(supabase.hostname) && web.origin!==supabase.origin
  } catch { return false }
}
