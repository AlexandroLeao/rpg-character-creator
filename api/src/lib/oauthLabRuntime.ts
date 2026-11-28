import { createLocalSupabaseOAuthAdapter } from './oauthSupabaseAdapter.js'
import { createOAuthCaptchaVerifier } from './oauthCaptcha.js'
import { createPersistentOAuthBroker } from './oauthPersistentBroker.js'
import { createOAuthHttpBoundary, startOAuthSweep } from './oauthHttpBoundary.js'

/** Only the dedicated loopback lab can construct this runtime. The default app
 * does not call it. Keys are server-only; the caller owns the sweeper lifecycle. */
export function createOAuthLabRuntime(o: {
  enabled: boolean; supabaseOrigin: string; webOrigin: string; clientId: string;
  publishableKey: string; serviceKey: string; expectedEmail: string;
  encryptionKey: string; captchaSecret: string; request?: typeof fetch
}) {
  if (o.enabled !== true || o.webOrigin !== 'http://127.0.0.1:5173' ||
      o.supabaseOrigin !== 'http://127.0.0.1:54321' || !o.captchaSecret.trim() ||
      !o.publishableKey || !o.serviceKey || o.publishableKey === o.serviceKey ||
      /^[123]x0{10}/.test(o.captchaSecret)) throw Error('OAuth lab unavailable')
  const request = o.request ?? globalThis.fetch.bind(globalThis)
  const upstream: typeof fetch = async (input, init) => {
    const req = new Request(input, init), url = new URL(req.url)
    if (url.origin !== o.supabaseOrigin &&
        url.href !== 'https://oauth2.googleapis.com/revoke' &&
        url.href !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      throw Error('OAuth upstream rejected')
    }
    return request(req)
  }
  const { adapter, rpc } = createLocalSupabaseOAuthAdapter({ ...o, request: upstream })
  const captcha = createOAuthCaptchaVerifier({secret:o.captchaSecret, hostname:'127.0.0.1'}, upstream)
  const broker = createPersistentOAuthBroker({adapter,rpc,captcha,encryptionKey:o.encryptionKey,termsVersion:'af10-lab-v1',expectedEmail:o.expectedEmail,enabled:true})
  const handler = createOAuthHttpBoundary({origin:o.webOrigin,broker,enabled:true})
  return {handler,broker,startSweep:()=>startOAuthSweep(broker)}
}
