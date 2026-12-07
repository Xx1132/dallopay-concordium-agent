// On-chain anchoring with RegisterData. The audit head (latest entry hash) and the Merkle root
// of the whole log are CBOR-encoded and registered by the DalloPay agent account, so anyone can
// compare a downloaded audit log with what was committed on Concordium at that time.
import { AccountAddress, DataBlob, SequenceNumber, TransactionExpiry } from '@concordium/web-sdk'
import { Transaction } from '@concordium/web-sdk/transactions'
import { fromHex, toHex, nowSeconds } from './util.js'

const MAX_DATA = 256

// Minimal deterministic CBOR (RFC 8949) for maps of text keys to text/uint/bytes values.
function head(major, n) {
  if (n < 24) return [major << 5 | n]
  if (n < 0x100) return [major << 5 | 24, n]
  if (n < 0x10000) return [major << 5 | 25, n >> 8, n & 0xff]
  if (n < 0x100000000) return [major << 5 | 26, n >>> 24, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
  throw Error('CBOR integer too large')
}
function cborItem(v) {
  const enc = new TextEncoder()
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return head(0, v)
  if (v instanceof Uint8Array) return [...head(2, v.length), ...v]
  if (typeof v === 'string') { const b = enc.encode(v); return [...head(3, b.length), ...b] }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
    return [...head(5, keys.length), ...keys.flatMap(k => [...cborItem(k), ...cborItem(v[k])])]
  }
  throw Error('Unsupported CBOR value')
}
export const cborEncode = v => Uint8Array.from(cborItem(v))

export function cborDecode(bytes) {
  let i = 0
  const dec = new TextDecoder()
  const len = info => {
    if (info < 24) return info
    const n = {24: 1, 25: 2, 26: 4}[info]
    if (!n) throw Error('Unsupported CBOR length')
    let v = 0
    for (let k = 0; k < n; k++) v = v * 256 + bytes[i++]
    return v
  }
  const item = () => {
    const b = bytes[i++], major = b >> 5, n = len(b & 31)
    if (major === 0) return n
    if (major === 2) { const v = bytes.slice(i, i + n); i += n; return v }
    if (major === 3) { const v = dec.decode(bytes.slice(i, i + n)); i += n; return v }
    if (major === 5) { const o = {}; for (let k = 0; k < n; k++) { const key = item(); o[key] = item() } return o }
    throw Error('Unsupported CBOR major type ' + major)
  }
  const value = item()
  if (i !== bytes.length) throw Error('Trailing CBOR bytes')
  return value
}

export function auditAnchorPayload({seq, head: headHash, merkle, agentId}) {
  const data = cborEncode({t: 'DPAUDIT', v: 1, agent: agentId, seq, head: fromHex(headHash), root: fromHex(merkle)})
  if (data.length > MAX_DATA) throw Error('Anchor payload too large')
  return data
}

export function decodeAuditAnchor(hex) {
  const v = cborDecode(fromHex(hex))
  if (v?.t !== 'DPAUDIT') throw Error('Not a DalloPay audit anchor')
  return {version: v.v, agentId: v.agent, seq: v.seq, head: toHex(v.head), merkle: toHex(v.root)}
}

/** Build, sign and submit a RegisterData transaction. Returns {txHash, payloadHex}. */
export async function registerData({chain, sender, signer, data}) {
  if (data.length > MAX_DATA) throw Error('RegisterData payload exceeds 256 bytes')
  const nonce = await (chain.reserveNonce ?? chain.nextNonce)(sender)
  const tx = Transaction.registerData({data: new DataBlob(data)})
    .addMetadata({sender: AccountAddress.fromBase58(sender), nonce: SequenceNumber.create(nonce), expiry: TransactionExpiry.fromEpochSeconds(nowSeconds() + 300)})
    .build()
  const finalized = await Transaction.signAndFinalize(tx, signer)
  const txHash = await chain.submit(finalized)
  return {txHash, payloadHex: toHex(data)}
}

/** Check that a finalized transaction registered exactly these bytes (independent wallet-proxy read). */
export async function verifyRegisteredData(chain, txHash, expectedHex) {
  const s = await chain.status(txHash)
  const onChain = (s.registeredData ?? '').toLowerCase()
  return {finalized: s.status === 'finalized', success: s.outcome === 'success', sender: s.sender ?? null,
    block: s.blockHashes?.[0] ?? null, registeredData: onChain || null,
    matches: !!onChain && onChain === expectedHex.toLowerCase()}
}
