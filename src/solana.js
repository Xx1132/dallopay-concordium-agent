// Solana devnet settlement leg, built by hand (no @solana/web3.js): a legacy transaction with a System
// Program transfer and an SPL Memo v2 instruction, signed with Ed25519 and sent over JSON-RPC. The memo
// ties the Solana transfer to the Concordium payment it settles.
import { ed25519 } from '@noble/curves/ed25519.js'
import { base58 } from './cis8.js'
import { HttpError } from './util.js'

export const SOLANA_DEVNET = Object.freeze({
  name: 'solana-devnet', caip2: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
  rpc: 'https://api.devnet.solana.com',
  // Public devnet nodes, tried in order. api.devnet.solana.com refuses Cloudflare Worker addresses.
  rpcs: ['https://api.devnet.solana.com', 'https://solana-devnet.api.onfinality.io/public', 'https://solana-devnet.gateway.tatum.io'], explorer: sig => `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
  addressExplorer: a => `https://explorer.solana.com/address/${a}?cluster=devnet`
})
export const SYSTEM_PROGRAM = '11111111111111111111111111111111'
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export function base58decode(str) {
  if (typeof str !== 'string' || !str.length) throw Error('Invalid base58')
  let n = 0n
  for (const c of str) { const i = B58.indexOf(c); if (i < 0) throw Error('Invalid base58'); n = n * 58n + BigInt(i) }
  const bytes = []
  while (n > 0n) { bytes.unshift(Number(n & 0xffn)); n >>= 8n }
  for (const c of str) { if (c !== '1') break; bytes.unshift(0) }
  return Uint8Array.from(bytes)
}
export function solanaKey(address) {
  const k = base58decode(address)
  if (k.length !== 32) throw new HttpError(400, 'invalid_solana_address', 'Expected a 32-byte base58 Solana address')
  return k
}

const shortVec = n => { const out = []; for (;;) { let b = n & 0x7f; n >>= 7; if (n) { out.push(b | 0x80) } else { out.push(b); return out } } }
const u64le = v => { const out = new Uint8Array(8); let n = BigInt(v); for (let i = 0; i < 8; i++) { out[i] = Number(n & 0xffn); n >>= 8n } return out }

/** Legacy message: [from(signer,w), to(w), System, Memo] -> transfer + memo. */
export function transferMessage({from, to, lamports, memo, recentBlockhash}) {
  const keys = [from, solanaKey(to), solanaKey(SYSTEM_PROGRAM), solanaKey(MEMO_PROGRAM)]
  const transferData = new Uint8Array([2, 0, 0, 0, ...u64le(lamports)])
  const memoData = new TextEncoder().encode(memo)
  if (memoData.length > 400) throw Error('Memo too long')
  return Uint8Array.from([
    1, 0, 2,                               // 1 signer, 0 read-only signed, 2 read-only unsigned (the programs)
    ...shortVec(keys.length), ...keys.flatMap(k => [...k]),
    ...solanaKey(recentBlockhash),
    ...shortVec(2),
    2, ...shortVec(2), 0, 1, ...shortVec(transferData.length), ...transferData,
    3, ...shortVec(1), 0, ...shortVec(memoData.length), ...memoData
  ])
}

export function signTransfer({secret, publicKey, to, lamports, memo, recentBlockhash}) {
  const message = transferMessage({from: publicKey, to, lamports, memo, recentBlockhash})
  const signature = ed25519.sign(message, secret)
  const tx = Uint8Array.from([...shortVec(1), ...signature, ...message])
  return {signature: base58(signature), message, tx}
}

const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s) }

export function createSolana({rpcs = SOLANA_DEVNET.rpcs, fetchImpl = (...a) => fetch(...a)} = {}) {
  let id = 0, preferred = 0
  const refused = (status, msg) => status === 403 || status === 429 || status >= 500 || /blocked|rate.?limit|forbidden|too many|paid plan|api key|exceeded your limit/i.test(msg ?? '')
  async function call(method, params) {
    let last
    for (let k = 0; k < rpcs.length * 3; k++) {
      const i = (preferred + Math.floor(k / 3)) % rpcs.length
      if (k % 3) await new Promise(r => setTimeout(r, 1200 * (k % 3)))  // public nodes rate-limit bursts: back off, then try the next node
      try {
        const r = await fetchImpl(rpcs[i], {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: ++id, method, params}), signal: AbortSignal.timeout(20000)})
        let body = await r.json().catch(() => ({error: {message: 'HTTP ' + r.status}}))
        if (!body.error && !('result' in body)) body = {error: {message: body.message ?? 'HTTP ' + r.status}}   // a gateway's own refusal (no JSON-RPC envelope)
        if (body.error && refused(r.status, body.error.message)) { last = Error(`Solana ${method} (${new URL(rpcs[i]).host}): ${body.error.message}`); continue }
        if (body.error) throw Object.assign(Error(`Solana ${method}: ${body.error.message}`), {rpcCode: body.error.code, final: true})
        preferred = i
        return body.result
      } catch (e) { if (e.final) throw e; last = e }
    }
    throw last
  }
  return {
    call,
    balance: async address => BigInt((await call('getBalance', [address, {commitment: 'confirmed'}])).value),
    blockhash: async () => (await call('getLatestBlockhash', [{commitment: 'finalized'}])).value.blockhash,
    send: async tx => call('sendTransaction', [b64(tx), {encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5}]),
    async waitFinalized(signature, timeoutMs = 60000) {
      const until = Date.now() + timeoutMs
      for (;;) {
        const s = (await call('getSignatureStatuses', [[signature], {searchTransactionHistory: true}])).value[0]
        if (s?.err) return {status: 'failed', err: s.err, slot: s.slot}
        if (s?.confirmationStatus === 'finalized') return {status: 'finalized', slot: s.slot}
        if (Date.now() > until) return {status: s?.confirmationStatus ?? 'unknown', slot: s?.slot ?? null}
        await new Promise(r => setTimeout(r, 3000))
      }
    },
    /** Read a settlement transfer back from the chain: payer, recipient, lamports and memo. */
    async readTransfer(signature) {
      const t = await call('getTransaction', [signature, {encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0}])
      if (!t) return null
      const ix = t.transaction.message.instructions
      const transfer = ix.find(i => i.program === 'system' && i.parsed?.type === 'transfer')?.parsed?.info
      const memo = ix.find(i => i.programId === MEMO_PROGRAM)?.parsed ?? null
      return {slot: t.slot, blockTime: t.blockTime, success: t.meta?.err === null, fee: t.meta?.fee,
        from: transfer?.source ?? null, to: transfer?.destination ?? null, lamports: transfer?.lamports != null ? String(transfer.lamports) : null, memo}
    }
  }
}
