// Runtime-neutral helpers (Node 22 and Cloudflare Workers): WebCrypto, TextEncoder, fetch.
const enc = new TextEncoder()

export const toHex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
export function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length % 2 || !/^[0-9a-f]*$/i.test(hex)) throw Error('Invalid hex')
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export async function sha256(data) {
  const bytes = typeof data === 'string' ? enc.encode(data) : data
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
}
export const sha256Hex = async data => toHex(await sha256(data))

// Deterministic JSON: sorted object keys, bigint as decimal string. Used for audit hashing.
export function canonicalJson(value) {
  if (typeof value === 'bigint') return JSON.stringify(value.toString())
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null)
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']'
  return '{' + Object.keys(value).filter(k => value[k] !== undefined).sort()
    .map(k => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}'
}

// The SDK's JSON uses bigint; x402 payloads carry numbers when safe, strings otherwise.
export function jsonSafe(value) {
  if (typeof value === 'bigint') return value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(value) : value.toString()
  if (Array.isArray(value)) return value.map(jsonSafe)
  if (value && typeof value === 'object' && value.constructor === Object) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, jsonSafe(v)]))
  return value
}

export const nowSeconds = () => Math.floor(Date.now() / 1000)
export const randomHex = (n = 16) => toHex(crypto.getRandomValues(new Uint8Array(n)))

export async function fetchJson(url, init = {}, timeoutMs = 20000) {
  const response = await fetch(url, {...init, signal: AbortSignal.timeout(timeoutMs)})
  const text = await response.text()
  let body
  try { body = text ? JSON.parse(text) : null } catch { body = {raw: text.slice(0, 500)} }
  if (!response.ok) {
    const error = Error(`HTTP ${response.status} from ${new URL(url).host}: ${(body?.message ?? body?.error ?? text).toString().slice(0, 200)}`)
    error.status = response.status
    error.body = body
    throw error
  }
  return body
}

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

// CCD amounts as exact integers (microCCD). "1.25" -> 1250000n
export function parseCcd(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,13})(\.\d{1,6})?$/.test(value)) throw new HttpError(400, 'invalid_amount', 'Use a positive CCD amount with at most six decimal places')
  const [whole, fraction = ''] = value.split('.')
  const micro = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'))
  if (micro <= 0n) throw new HttpError(400, 'invalid_amount', 'Amount must be positive')
  return micro
}
export function formatCcd(micro) {
  const v = BigInt(micro)
  const frac = (v % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
  return (v / 1_000_000n).toString() + (frac ? '.' + frac : '')
}
