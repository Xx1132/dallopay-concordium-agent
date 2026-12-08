// Base Sepolia settlement leg, built by hand: an EIP-1559 (type 2) transfer whose calldata carries the
// settlement memo, RLP-encoded and signed with secp256k1. If the treasury holds no Sepolia ETH, the
// signed transaction is still returned: anyone can recover its signer and read its recipient, and it
// can be broadcast unchanged once the treasury is funded (its nonce stays valid until then).
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { fromHex, toHex } from './util.js'
import { evmAddress } from './cis8.js'

export const BASE_SEPOLIA = Object.freeze({
  name: 'base-sepolia', chainId: 84532, caip2: 'eip155:84532', rpc: 'https://sepolia.base.org',
  rpcs: ['https://sepolia.base.org', 'https://base-sepolia-rpc.publicnode.com', 'https://base-sepolia.drpc.org', 'https://base-sepolia.gateway.tenderly.co'],
  explorer: tx => `https://sepolia.basescan.org/tx/${tx}`, addressExplorer: a => `https://sepolia.basescan.org/address/${a}`
})

const big = v => { let n = BigInt(v); if (n === 0n) return new Uint8Array(0); const out = []; while (n > 0n) { out.unshift(Number(n & 0xffn)); n >>= 8n } return Uint8Array.from(out) }
function rlp(item) {
  if (Array.isArray(item)) { const body = item.flatMap(i => [...rlp(i)]); return Uint8Array.from([...rlpLen(body.length, 0xc0), ...body]) }
  const b = item instanceof Uint8Array ? item : big(item)
  if (b.length === 1 && b[0] < 0x80) return b
  return Uint8Array.from([...rlpLen(b.length, 0x80), ...b])
}
function rlpLen(len, offset) { if (len < 56) return [offset + len]; const l = big(len); return [offset + 55 + l.length, ...l] }

// EIP-7623 floor (Prague): 21000 + 10 per calldata token, a non-zero byte being 4 tokens.
export function calldataGas(data) { let g = 21000n; for (const b of data) g += b ? 40n : 10n; return g }

export function signEip1559({secret, chainId = BASE_SEPOLIA.chainId, nonce, maxPriorityFeePerGas, maxFeePerGas, to, value, data}) {
  const gas = calldataGas(data)
  const fields = [chainId, nonce, maxPriorityFeePerGas, maxFeePerGas, gas, fromHex(to.replace(/^0x/, '').toLowerCase()), value, data, []]
  const unsigned = Uint8Array.from([2, ...rlp(fields)])
  const sig = secp256k1.sign(keccak_256(unsigned), secret, {prehash: false, format: 'recovered'})
  const recovery = sig[0], r = sig.slice(1, 33), s = sig.slice(33, 65)
  const strip = b => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; return b.slice(i) }
  const raw = Uint8Array.from([2, ...rlp([...fields, recovery, strip(r), strip(s)])])
  return {raw: '0x' + toHex(raw), hash: '0x' + toHex(keccak_256(raw)), gas: gas.toString()}
}

function rlpDecode(bytes, pos = 0) {
  const p = bytes[pos]
  if (p < 0x80) return {item: bytes.slice(pos, pos + 1), end: pos + 1}
  const readLen = (lenOfLen, at) => { let n = 0; for (let i = 0; i < lenOfLen; i++) n = n * 256 + bytes[at + i]; return n }
  if (p < 0xb8) return {item: bytes.slice(pos + 1, pos + 1 + p - 0x80), end: pos + 1 + p - 0x80}
  if (p < 0xc0) { const ll = p - 0xb7, len = readLen(ll, pos + 1); return {item: bytes.slice(pos + 1 + ll, pos + 1 + ll + len), end: pos + 1 + ll + len} }
  let start, end
  if (p < 0xf8) { start = pos + 1; end = start + p - 0xc0 } else { const ll = p - 0xf7; start = pos + 1 + ll; end = start + readLen(ll, pos + 1) }
  const items = []
  for (let at = start; at < end;) { const d = rlpDecode(bytes, at); items.push(d.item); at = d.end }
  return {item: items, end}
}
const toBig = b => b.reduce((n, x) => n * 256n + BigInt(x), 0n)

/** Decode a signed type-2 transaction and recover its signer from the signature (no node needed). */
export function decodeSignedTx(rawHex) {
  const raw = fromHex(String(rawHex).replace(/^0x/, ''))
  if (raw[0] !== 2) throw Error('Not an EIP-1559 transaction')
  const f = rlpDecode(raw, 1).item
  const [chainId, nonce, tip, maxFee, gas, to, value, data, access, yParity, r, s] = f
  const unsigned = Uint8Array.from([2, ...rlp([chainId, nonce, tip, maxFee, gas, to, value, data, access])])
  const pad = b => Uint8Array.from([...new Uint8Array(32 - b.length), ...b])
  const sig = Uint8Array.from([Number(toBig(yParity)), ...pad(r), ...pad(s)])
  const pub = secp256k1.Signature.fromBytes(sig, 'recovered').recoverPublicKey(keccak_256(unsigned))
  return {chainId: Number(toBig(chainId)), nonce: toBig(nonce).toString(), to: '0x' + toHex(to), value: toBig(value).toString(),
    memo: new TextDecoder().decode(data), from: evmAddress(toHex(pub.toBytes(false))), hash: '0x' + toHex(keccak_256(raw))}
}

export function createEvm({rpcs = BASE_SEPOLIA.rpcs, fetchImpl = (...a) => fetch(...a)} = {}) {
  let id = 0, preferred = 0
  // Public nodes, tried in order; a node that refuses or answers without a result is skipped. A JSON-RPC
  // error about the transaction itself (e.g. insufficient funds) is final.
  async function call(method, params) {
    let last
    for (let k = 0; k < rpcs.length; k++) {
      const i = (preferred + k) % rpcs.length
      try {
        const r = await fetchImpl(rpcs[i], {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: ++id, method, params}), signal: AbortSignal.timeout(20000)})
        const body = await r.json()
        if (body.error && !/rate|limit|blocked|forbidden|too many|unauthor/i.test(body.error.message ?? '') && r.ok) throw Object.assign(Error(`Base ${method}: ${body.error.message}`), {final: true})
        if (body.error || !('result' in body)) { last = Error(`Base ${method} (${new URL(rpcs[i]).host}): ${body.error?.message ?? 'HTTP ' + r.status}`); continue }
        preferred = i
        return body.result
      } catch (e) { if (e.final) throw e; last = e }
    }
    throw last
  }
  return {
    call,
    balance: async a => BigInt(await call('eth_getBalance', [a, 'latest'])),
    nonce: async a => BigInt(await call('eth_getTransactionCount', [a, 'pending'])),
    async fees() {
      const block = await call('eth_getBlockByNumber', ['latest', false])
      const base = BigInt(block.baseFeePerGas ?? '0x0'), tip = 1_000_000n
      return {maxPriorityFeePerGas: tip, maxFeePerGas: base * 2n + tip}
    },
    send: raw => call('eth_sendRawTransaction', [raw]),
    async waitReceipt(hash, timeoutMs = 60000) {
      const until = Date.now() + timeoutMs
      for (;;) {
        const r = await call('eth_getTransactionReceipt', [hash])
        if (r) return {status: r.status === '0x1' ? 'success' : 'failed', block: Number(r.blockNumber)}
        if (Date.now() > until) return {status: 'pending'}
        await new Promise(res => setTimeout(res, 2000))
      }
    },
    async readTransfer(hash) {
      const [t, r] = await Promise.all([call('eth_getTransactionByHash', [hash]), call('eth_getTransactionReceipt', [hash])])
      if (!t) return null
      return {from: t.from, to: t.to, value: BigInt(t.value).toString(), memo: new TextDecoder().decode(fromHex((t.input ?? '0x').slice(2))),
        block: r ? Number(r.blockNumber) : null, success: r ? r.status === '0x1' : null}
    }
  }
}
