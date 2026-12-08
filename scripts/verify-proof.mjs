#!/usr/bin/env node
// Independent check of a Merkle inclusion proof from GET /api/audit/merkle-proof?id=…: no install and no
// DalloPay code. It recomputes the leaf from the audit entry, folds the sibling path to the root with
// Node's own SHA-256, then reads the anchor transaction from the public Concordium wallet-proxy and
// compares the root and tree size registered on chain (RegisterData).
//
//   node scripts/verify-proof.mjs <audit seq | DP-…invoice | DS-…settlement | tx hash> [base-url]
//   node scripts/verify-proof.mjs proof.json            a saved proof
//   curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify-proof.mjs | node --input-type=module - DP-…
import crypto from 'node:crypto'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const LIVE = 'https://dallopay-concordium-agent.nanna5934.workers.dev'
const WALLET_PROXY = 'https://wallet-proxy.testnet.concordium.com'
const sha256 = data => crypto.createHash('sha256').update(data).digest()
const canonical = v => typeof v === 'bigint' ? JSON.stringify(v.toString()) : v === null || typeof v !== 'object' ? JSON.stringify(v ?? null) : Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
  : '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
export const leafOf = e => sha256(canonical({seq: e.seq, ts: e.ts, type: e.type, data: e.data, prev: e.prev})).toString('hex')
export function fold(leafHex, path) {
  let acc = Buffer.from(leafHex, 'hex')
  for (const step of path) { const sib = Buffer.from(step.hash, 'hex'); acc = sha256(Buffer.concat(step.position === 'left' ? [Buffer.from([1]), sib, acc] : [Buffer.from([1]), acc, sib])) }
  return acc.toString('hex')
}
/** The anchor payload: a CBOR map of text keys to text, unsigned integers and byte strings. */
export function decodeAnchor(hex) {
  const b = Buffer.from(hex, 'hex')
  let i = 0
  const len = info => { if (info < 24) return info; const n = {24: 1, 25: 2, 26: 4}[info]; if (!n) throw Error('unsupported CBOR length'); let v = 0; for (let k = 0; k < n; k++) v = v * 256 + b[i++]; return v }
  const item = () => {
    const first = b[i++], major = first >> 5, n = len(first & 31)
    if (major === 0) return n
    if (major === 2) { const v = b.subarray(i, i + n); i += n; return v.toString('hex') }
    if (major === 3) { const v = b.subarray(i, i + n).toString('utf8'); i += n; return v }
    if (major === 5) { const o = {}; for (let k = 0; k < n; k++) { const key = item(); o[key] = item() } return o }
    throw Error('unsupported CBOR type ' + major)
  }
  const v = item()
  if (i !== b.length || v?.t !== 'DPAUDIT') throw Error('not a DalloPay audit anchor')
  return {agentId: v.agent, seq: v.seq, head: v.head, root: v.root}
}
const walletProxyTx = async hash => {
  const r = await fetch(`${WALLET_PROXY}/v0/submissionStatus/${hash}`, {signal: AbortSignal.timeout(25000)})
  if (!r.ok) throw Error(`wallet-proxy HTTP ${r.status}`)
  return r.json()
}

/** Check a proof object. `readTx(hash)` returns the wallet-proxy status of a transaction (null: no chain read). */
export async function verifyProof(p, {readTx = walletProxyTx, log = () => {}} = {}) {
  const checks = []
  const ok = (pass, label, detail = '') => { checks.push({pass: !!pass, label, detail}); log(`${pass ? '✓' : '✗'} ${label}${detail ? '  (' + detail + ')' : ''}`); return !!pass }
  ok(p?.type === 'dallopay.merkle-inclusion-proof.v1' && !!p.entry && Array.isArray(p.path), 'Proof format', String(p?.type))
  const leaf = p?.entry ? leafOf(p.entry) : ''
  ok(leaf === p.leaf && leaf === p.entry?.hash, 'Leaf: SHA-256 of the audit entry, recomputed', `entry #${p.entry?.seq} ${p.entry?.type}, ${leaf.slice(0, 16)}…`)
  ok(p.leafIndex === p.entry?.seq - 1 && p.leafIndex < p.treeSize, 'Leaf index is the entry’s place in the log', `leaf ${p.leafIndex} of ${p.treeSize}`)
  // The path length and its left/right turns must be the ones this index has in a tree of this size.
  let n = p.treeSize, i = p.leafIndex, shape = true, k = 0
  for (; n > 1; n = Math.ceil(n / 2), i = Math.floor(i / 2), k++) if (p.path[k]?.position !== (i % 2 ? 'left' : 'right')) shape = false
  ok(shape && k === p.path.length, 'Path shape matches the leaf index and tree size', `${p.path.length} sibling hashes`)
  const root = fold(leaf, p.path)
  ok(root === p.root, 'Root: the leaf folded with its sibling path', root.slice(0, 16) + '…')
  if (p.receipt) ok(p.entry.data?.invoice === p.receipt.invoice && (!p.entry.data?.tx || p.entry.data.tx === p.receipt.txHash), 'The entry is the receipt of this invoice and payment transaction', p.receipt.invoice)
  if (!p.anchor?.txHash) { ok(false, 'An on-chain anchor covers this entry', 'not anchored yet'); return done() }
  let decoded = null
  try { decoded = decodeAnchor(p.anchor.registerDataHex) } catch (e) { ok(false, 'Anchor bytes decode (CBOR)', e.message) }
  if (decoded) ok(decoded.root === root && decoded.seq === p.treeSize, 'The anchor bytes carry this root and tree size', `seq ${decoded.seq}`)
  if (readTx) {
    try {
      const s = await readTx(p.anchor.txHash)
      ok(s.status === 'finalized' && s.outcome === 'success', 'Anchor transaction is finalized on Concordium', p.anchor.txHash.slice(0, 16) + '…')
      const onChain = String(s.registeredData ?? '').toLowerCase()
      let chain = null
      try { chain = decodeAnchor(onChain) } catch { /* reported below */ }
      ok(!!chain && chain.root === root && chain.seq === p.treeSize, 'RegisterData read from the wallet-proxy carries the same root and tree size', chain ? `root ${chain.root.slice(0, 16)}…, seq ${chain.seq}` : 'no RegisterData in this transaction')
    } catch (e) { ok(false, 'Anchor transaction read from the Concordium wallet-proxy', e.message) }
  } else log('· chain read skipped')
  return done()
  function done() { const failures = checks.filter(c => !c.pass).length; return {ok: failures === 0, failures, checks, root, leaf} }
}

const invoked = process.argv[1]
let direct = invoked === '-'
if (!direct && invoked) { try { direct = realpathSync(invoked) === realpathSync(fileURLToPath(import.meta.url)) } catch { /* imported */ } }
if (direct) {
  const args = process.argv.slice(2)
  const target = args.find(a => !a.startsWith('--') && !/^https?:/.test(a))
  const base = (args.find(a => /^https?:/.test(a)) ?? LIVE).replace(/\/+$/, '')
  if (!target) { console.error('usage: verify-proof.mjs <audit seq | DP-… | DS-… | tx hash | proof.json> [base-url] [--offline]'); process.exit(2) }
  let proof
  if (existsSync(target)) proof = JSON.parse(readFileSync(target, 'utf8'))
  else {
    const url = `${base}/api/audit/merkle-proof?id=${encodeURIComponent(target)}`
    const r = await fetch(url, {signal: AbortSignal.timeout(30000)})
    if (!r.ok) { console.error(`${url} -> HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); process.exit(2) }
    proof = await r.json()
  }
  console.log(`Merkle inclusion proof for ${proof.id}: audit entry #${proof.entry?.seq} (${proof.entry?.type}) in a tree of ${proof.treeSize}\n`)
  const result = await verifyProof(proof, {readTx: args.includes('--offline') ? null : walletProxyTx, log: line => console.log(line)})
  if (proof.anchor?.explorer) console.log('· anchor: ' + proof.anchor.explorer)
  console.log(result.ok ? '\nIncluded: this entry is a leaf of the Merkle tree anchored on Concordium.' : `\n${result.failures} check(s) FAILED.`)
  process.exit(result.ok ? 0 : 1)
}
