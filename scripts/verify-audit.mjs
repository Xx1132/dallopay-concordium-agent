#!/usr/bin/env node
// Independent check of a DalloPay audit evidence bundle (GET /api/audit/export): no install and no
// DalloPay code. Node's own crypto (OpenSSL) recomputes the SHA-256 hash chain and the Merkle root and
// verifies the ML-DSA-65 (Node 24+) and Ed25519 signatures; every on-chain fact is read from the public
// Concordium wallet-proxy, not from DalloPay.
//
//   node scripts/verify-audit.mjs                         the live bundle
//   node scripts/verify-audit.mjs <file.json | url>       a downloaded bundle, or another deployment
//   node scripts/verify-audit.mjs <file|url> --all        read every anchor from chain (default: the latest 12)
//   node scripts/verify-audit.mjs <file|url> --offline    no chain reads at all
//   curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify-audit.mjs | node --input-type=module -
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const LIVE = 'https://dallopay-concordium-agent.nanna5934.workers.dev/api/audit/export?download=0'
const WALLET_PROXY = 'https://wallet-proxy.testnet.concordium.com'
const GENESIS = '0'.repeat(64)

const sha256 = data => crypto.createHash('sha256').update(data).digest()
const canonical = v => typeof v === 'bigint' ? JSON.stringify(v.toString()) : v === null || typeof v !== 'object' ? JSON.stringify(v ?? null) : Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
  : '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
const entryHash = e => sha256(canonical({seq: e.seq, ts: e.ts, type: e.type, data: e.data, prev: e.prev})).toString('hex')
function merkleRoot(hashes) {
  if (!hashes.length) return GENESIS
  let level = hashes.map(h => Buffer.from(h, 'hex'))
  while (level.length > 1) {
    const next = []
    for (let i = 0; i < level.length; i += 2) next.push(sha256(Buffer.concat([Buffer.from([1]), level[i], level[i + 1] ?? level[i]])))
    level = next
  }
  return level[0].toString('hex')
}
/** The anchor payload: a CBOR map of text keys to text, unsigned integers and byte strings. */
function decodeAnchor(hex) {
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
  return {agentId: v.agent, seq: v.seq, head: v.head, merkle: v.root}
}

const walletProxyTx = async hash => {
  const r = await fetch(`${WALLET_PROXY}/v0/submissionStatus/${hash}`, {signal: AbortSignal.timeout(25000)})
  if (!r.ok) throw Error(`wallet-proxy HTTP ${r.status}`)
  return r.json()
}

/**
 * Check a bundle. `readTx(hash)` returns the wallet-proxy submission status of a transaction (null to
 * skip chain reads); `chainAnchors` is how many of the newest anchors to read from chain.
 * Returns {ok, failures, checks: [{pass, label, detail}]}.
 */
export async function verifyBundle(bundle, {readTx = walletProxyTx, chainAnchors = 12, log = () => {}} = {}) {
  const checks = []
  const ok = (pass, label, detail = '') => { checks.push({pass: !!pass, label, detail}); log(`${pass ? '✓' : '✗'} ${label}${detail ? '  (' + detail + ')' : ''}`); return !!pass }
  const note = text => log('· ' + text)
  ok(bundle?.type === 'dallopay.audit-evidence-bundle.v1', 'Bundle type', String(bundle?.type))
  const entries = bundle?.log?.entries ?? []

  // 1. The hash chain, entry by entry.
  let prev = GENESIS, broken = null
  for (const e of entries) {
    if (e.prev !== prev) { broken = `entry ${e.seq}: prev link`; break }
    if (entryHash(e) !== e.hash) { broken = `entry ${e.seq}: hash`; break }
    prev = e.hash
  }
  ok(!broken && entries.length > 0, 'SHA-256 hash chain: every entry hash and prev link recomputed', broken ?? `${entries.length} entries from genesis`)
  const hashes = entries.map(e => e.hash)
  ok(prev === bundle.log.head, 'Head hash equals the last entry', prev.slice(0, 16) + '…')
  ok(merkleRoot(hashes) === bundle.log.merkle, 'Merkle root over all entry hashes', String(bundle.log.merkle).slice(0, 16) + '…')
  ok(entries.every((e, i) => e.seq === i + 1), 'Sequence numbers are 1…n with no gap')

  // 2. The keys, and the signed manifest over exactly these entries.
  const keys = bundle.signatures?.keys
  let pqKey = null, edKey = null, keyId = null
  if (keys) {
    const pqRaw = Buffer.from(keys.mldsa65.publicKey, 'base64')
    keyId = sha256(pqRaw).toString('hex')
    ok(keyId === keys.mldsa65.sha256, 'ML-DSA-65 public key fingerprint', keyId.slice(0, 16) + '…')
    try { pqKey = crypto.createPublicKey({key: {kty: 'AKP', alg: 'ML-DSA-65', pub: pqRaw.toString('base64url')}, format: 'jwk'}) }
    catch { note('this Node has no ML-DSA (needs Node 24+): post-quantum signatures are skipped, Ed25519 is still checked') }
    edKey = crypto.createPublicKey({key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(keys.ed25519.publicKey, 'hex')]), format: 'der', type: 'spki'})
  } else ok(false, 'Attestation keys are in the bundle')
  const signed = (att, label) => {
    const msg = Buffer.from('DalloPay attestation v1\n' + canonical(att.statement), 'utf8')
    const pq = att.signatures?.find(s => s.alg === 'ML-DSA-65'), ed = att.signatures?.find(s => s.alg === 'Ed25519')
    let good = true
    if (pqKey) good = ok(!!pq && pq.keyId === keyId && crypto.verify(null, msg, pqKey, Buffer.from(pq.signature, 'base64')), `${label}: ML-DSA-65 (FIPS 204) signature, verified by OpenSSL`) && good
    good = ok(!!ed && !!edKey && crypto.verify(null, msg, edKey, Buffer.from(ed.signature, 'hex')), `${label}: Ed25519 signature`) && good
    return good
  }
  const manifest = bundle.signatures?.manifest
  if (manifest && keys) {
    const m = manifest.statement
    ok(m.type === 'dallopay.audit-export.v1' && m.entries === entries.length && m.lastSeq === (entries.at(-1)?.seq ?? 0) && m.head === prev && m.merkle === merkleRoot(hashes), 'Signed manifest names this log: count, head and Merkle root')
    ok(m.entriesSha256 === sha256(canonical(entries)).toString('hex'), 'Signed manifest covers these exact entries (SHA-256 of their canonical JSON)', String(m.entriesSha256).slice(0, 16) + '…')
    signed(manifest, 'Manifest')
  } else ok(false, 'Signed manifest is in the bundle')

  // 3. The keys are pinned on chain.
  if (readTx && keys?.onChainAnchor?.txHash) {
    try {
      const s = await readTx(keys.onChainAnchor.txHash)
      const text = s.registeredData ? Buffer.from(s.registeredData, 'hex').toString('utf8') : ''
      ok(s.status === 'finalized' && text === `dallopay:pqkey:v1:ML-DSA-65:${keyId}:Ed25519:${keys.ed25519.publicKey}`, 'Attestation keys are pinned on Concordium (RegisterData)', keys.onChainAnchor.txHash.slice(0, 16) + '…')
    } catch (e) { ok(false, 'Attestation keys are pinned on Concordium (RegisterData)', e.message) }
  } else if (readTx) ok(false, 'Attestation keys are pinned on Concordium', 'no key anchor in the bundle')

  // 4. Every anchor against the log; the newest ones against the chain.
  const anchors = bundle.anchors?.list ?? []
  let offline = 0, attested = 0
  for (const a of anchors) {
    let d
    try { d = decodeAnchor(a.registerDataHex) } catch { d = null }
    const prefix = hashes.slice(0, a.auditSeq)
    const good = !!d && d.seq === a.auditSeq && prefix.length === a.auditSeq && d.head === prefix.at(-1) && d.merkle === merkleRoot(prefix) && d.head === a.head && d.merkle === a.merkle
    if (good) offline++
    else ok(false, `Anchor for entry ${a.auditSeq} equals the log prefix it names`, String(a.txHash).slice(0, 16) + '…')
    if (a.attestation) {
      const st = a.attestation.statement
      const msg = Buffer.from('DalloPay attestation v1\n' + canonical(st), 'utf8')
      const pq = a.attestation.signatures?.find(s => s.alg === 'ML-DSA-65'), ed = a.attestation.signatures?.find(s => s.alg === 'Ed25519')
      const sigs = (!pqKey || (!!pq && pq.keyId === keyId && crypto.verify(null, msg, pqKey, Buffer.from(pq.signature, 'base64')))) && !!ed && !!edKey && crypto.verify(null, msg, edKey, Buffer.from(ed.signature, 'hex'))
      if (sigs && st.auditSeq === a.auditSeq && st.head === a.head && st.merkle === a.merkle && st.registerDataHex === a.registerDataHex) attested++
      else ok(false, `Anchor for entry ${a.auditSeq}: attestation signs these RegisterData bytes`)
    }
  }
  ok(anchors.length > 0 && offline === anchors.length, 'Each anchor decodes (CBOR) to the head and Merkle root of the log prefix it names', `${offline} of ${anchors.length} anchors`)
  ok(attested > 0, `Anchor attestations sign the RegisterData bytes (${pqKey ? 'ML-DSA-65 + ' : ''}Ed25519)`, `${attested} of ${anchors.length} anchors carry one`)
  if (readTx) {
    const newest = anchors.slice(-Math.max(1, chainAnchors))
    let onChain = 0
    for (let i = 0; i < newest.length; i += 6) {
      const results = await Promise.all(newest.slice(i, i + 6).map(async a => {
        try { const s = await readTx(a.txHash); return s.status === 'finalized' && s.outcome === 'success' && String(s.registeredData ?? '').toLowerCase() === a.registerDataHex.toLowerCase() && (!bundle.agent?.anchoringAccount || s.sender === bundle.agent.anchoringAccount) }
        catch { return false }
      }))
      results.forEach((good, k) => { if (good) onChain++; else ok(false, `Anchor transaction ${String(newest[i + k].txHash).slice(0, 16)}… is finalized with these RegisterData bytes`) })
    }
    ok(onChain === newest.length && newest.length > 0, 'Anchor transactions read from the Concordium wallet-proxy: finalized, same RegisterData bytes, sent by the agent account', `${onChain} of ${newest.length} newest anchors` + (newest.length < anchors.length ? `; --all reads all ${anchors.length}` : ''))
    const last = anchors.at(-1)
    if (last) note(`latest anchor covers entries 1…${last.auditSeq}: ${last.explorer}`)
  } else note('chain reads skipped (--offline)')
  const after = entries.length - (anchors.at(-1)?.auditSeq ?? 0)
  note(`${after} ${after === 1 ? 'entry' : 'entries'} after the latest anchor: covered by the hash chain and the signed manifest, and by the next anchor`)
  const failures = checks.filter(c => !c.pass).length
  return {ok: failures === 0, failures, checks}
}

const invoked = process.argv[1]
if (!invoked || invoked === '-' || import.meta.url === pathToFileURL(resolve(invoked)).href) {
  const args = process.argv.slice(2)
  const source = args.find(a => !a.startsWith('--')) ?? LIVE
  let bundle
  if (/^https?:/.test(source)) {
    const url = source.includes('/api/audit/export') ? source : source.replace(/\/+$/, '') + '/api/audit/export?download=0'
    const r = await fetch(url, {signal: AbortSignal.timeout(40000)})
    if (!r.ok) { console.error(`${url} -> HTTP ${r.status}`); process.exit(2) }
    bundle = await r.json()
  } else bundle = JSON.parse(readFileSync(source, 'utf8'))
  console.log(`DalloPay audit evidence bundle: ${source}`)
  console.log(`agent #${bundle.agent?.agentId} · ${bundle.log?.count} entries · ${bundle.anchors?.count} on-chain anchors · generated ${bundle.generatedAt}\n`)
  const result = await verifyBundle(bundle, {readTx: args.includes('--offline') ? null : walletProxyTx, chainAnchors: args.includes('--all') ? 1e9 : 12, log: line => console.log(line)})
  console.log(result.ok ? '\nAll checks passed.' : `\n${result.failures} check(s) FAILED.`)
  process.exit(result.ok ? 0 : 1)
}
