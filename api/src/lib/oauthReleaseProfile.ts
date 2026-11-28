/** Review-only contract. Never treat this identifier as an approved production notice. */
export const RELEASE_TERMS_VERSION = 'af10-terms-candidate-2026-11-28' as const
export const PUBLIC_TERMS_VERSION = 'af10-terms-v1' as const
export type ReleaseTermsVersion = typeof RELEASE_TERMS_VERSION | typeof PUBLIC_TERMS_VERSION
export const PUBLIC_WEB_ORIGIN = 'https://adventure-files-staging.vercel.app' as const
export const PUBLIC_BACKEND_ORIGIN = 'https://adventure-files-api-staging.onrender.com' as const
export const PUBLIC_SUPABASE_ORIGIN = 'https://sehadzbpkqtycalemjrg.supabase.co' as const
export const RELEASE_PATH = '/api/oauth' as const
export function exactHttpsOrigin(raw: string): URL {
  const u = new URL(raw)
  if (u.origin !== raw || u.protocol !== 'https:' || u.port || u.username || u.password || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(u.hostname) || /^[0-9.]+$/.test(u.hostname)) throw new Error('OAuth release configuration rejected')
  return u
}
export function releaseSupabaseOrigin(raw: string): URL {
  const u = exactHttpsOrigin(raw)
  if (!/^[a-z0-9]{20}\.supabase\.co$/.test(u.hostname)) throw new Error('OAuth release configuration rejected')
  return u
}
