/** Server-only verifier. No route or hosted activation in this increment. */
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const ACTION = 'adventure-google-oauth'

export type OAuthCaptchaConfig = {
  secret: string
  hostname: string
}

export type OAuthCaptchaResult = 'verified' | 'rejected' | 'unavailable'

type Request = typeof fetch

export function createOAuthCaptchaVerifier(
  config: OAuthCaptchaConfig,
  request: Request = globalThis.fetch.bind(globalThis),
  timeoutMs = 5000,
): (token: unknown) => Promise<OAuthCaptchaResult> {
  const { secret, hostname } = config
  // Only an exact deployment hostname (no wildcard, scheme or port).
  if (typeof secret !== 'string' || !secret.trim() || secret.length > 4096 ||
      typeof hostname !== 'string' || hostname.length > 253 ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(hostname) ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10000) {
    throw new Error('OAuth CAPTCHA configuration invalid')
  }
  return async (token: unknown): Promise<OAuthCaptchaResult> => {
    if (typeof token !== 'string' || token.length === 0 || token.length > 2048 || /\s/.test(token)) {
      return 'rejected'
    }
    try {
      const response = await request(SITEVERIFY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ secret, response: token }),
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) return 'unavailable'
      const result: unknown = await response.json()
      if (!result || typeof result !== 'object' || Array.isArray(result)) return 'unavailable'
      const data = result as Record<string, unknown>
      if (data.success === false) return 'rejected'
      if (data.success !== true) return 'unavailable'
      if (data.hostname !== hostname || data.action !== ACTION) return 'rejected'
      return 'verified'
    } catch {
      // No provider error, token, secret or body in logs or return values.
      return 'unavailable'
    }
  }
}
