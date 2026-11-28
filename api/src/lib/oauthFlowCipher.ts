import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const FLOW = /^[A-Za-z0-9_-]{43}$/
const MAX_PLAINTEXT = 16_384
const fail = () => new Error('OAuth flow state unavailable')
function decode(value: string, length?: number): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw fail()
  const bytes = Buffer.from(value, 'base64url')
  if (bytes.toString('base64url') !== value || (length !== undefined && bytes.length !== length)) throw fail()
  return bytes
}
function aad(flowId: string) {
  if (!FLOW.test(flowId)) throw fail()
  return Buffer.from(`adventure-files/af10-flow/v1/${flowId}`, 'utf8')
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
/** Server-only. Key must be a dedicated 32-byte base64url secret, shared by workers.
 * Rotation requires draining flows first. Never log encrypted or plaintext state.
 */
export function createOAuthFlowCipher(encodedKey: string) {
  const key = decode(encodedKey, 32)
  return {
    seal(flowId: string, value: Record<string, unknown>): string {
      try {
        if (!record(value)) throw fail()
        const bytes = Buffer.from(JSON.stringify(value), 'utf8')
        if (bytes.length > MAX_PLAINTEXT) throw fail()
        const nonce = randomBytes(12)
        const cipher = createCipheriv('aes-256-gcm', key, nonce)
        cipher.setAAD(aad(flowId))
        const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()])
        return ['v1', nonce.toString('base64url'), encrypted.toString('base64url'), cipher.getAuthTag().toString('base64url')].join('.')
      } catch { throw fail() }
    },
    open(flowId: string, envelope: string): Record<string, unknown> {
      try {
        if (typeof envelope !== 'string' || envelope.length > 24_000) throw fail()
        const parts = envelope.split('.')
        if (parts.length !== 4 || parts[0] !== 'v1') throw fail()
        const nonce = decode(parts[1], 12), encrypted = decode(parts[2]), tag = decode(parts[3], 16)
        if (encrypted.length > MAX_PLAINTEXT) throw fail()
        const decipher = createDecipheriv('aes-256-gcm', key, nonce)
        decipher.setAAD(aad(flowId)); decipher.setAuthTag(tag)
        const raw = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
        const value: unknown = JSON.parse(raw)
        if (!record(value)) throw fail()
        return value
      } catch { throw fail() }
    },
  }
}
