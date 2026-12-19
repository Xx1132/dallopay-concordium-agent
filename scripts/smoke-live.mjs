// Live smoke check of a deployment, GET only (no keys, no transactions). Used by CI every 6 hours.
//   AGENT_URL=https://… node scripts/smoke-live.mjs
import { createHash } from 'node:crypto'
import { ANCHORED_CARD, DALLOPAY, TESTNET } from '../src/config.js'
import { verifyBundle } from './verify-audit.mjs'
import { verifyProof } from './verify-proof.mjs'
import { checkCard } from '../packages/guard/x402-guard.mjs'

const base = (process.env.AGENT_URL ?? ANCHORED_CARD.publicUrl).replace(/\/$/, '')
const results = []
const check = async (id, fn) => {
  try { const detail = await fn(); results.push({id, pass: true, detail}) } catch (e) { results.push({id, pass: false, detail: e.message}) }
}
const get = async path => { const r = await fetch(path.startsWith('http') ? path : base + path); if (!r.ok) throw Error(`${path} -> HTTP ${r.status}`); return r }

await check('health', async () => (await (await get('/health')).json()))
await check('status_testnet_not_halted', async () => {
  const s = await (await get('/api/status')).json()
  if (s.caip2 !== TESTNET.caip2) throw Error('wrong network ' + s.caip2)
  if (s.halt?.halted) throw Error('agent is halted: ' + s.halt.reason)
  return {feePayer: s.facilitator?.feePayer, lastAnchor: s.lastAnchor?.txHash}
})
await check('agent_card_matches_on_chain_hash', async () => {
  const bytes = Buffer.from(await (await get('/.well-known/agent-card.json')).arrayBuffer())
  const sha = createHash('sha256').update(bytes).digest('hex')
  if (base === ANCHORED_CARD.publicUrl && sha !== ANCHORED_CARD.sha256) throw Error(`card ${sha} != anchored ${ANCHORED_CARD.sha256}`)
  return sha
})
await check('official_badge_check', async () => {
  const b = await (await get(`${TESTNET.registryRest}/badge-check/${DALLOPAY.badge}?network=${TESTNET.name}`)).json()
  const failed = Object.entries(b.checks ?? {}).filter(([, v]) => v === false).map(([k]) => k)
  if (b.badge_valid === false || failed.length) throw Error('badge-check failed: ' + (failed.join(',') || JSON.stringify(b.issues ?? b).slice(0, 200)))
  return {badge_valid: b.badge_valid ?? null}
})
await check('audit_chain_valid', async () => {
  const a = await (await get('/api/audit?limit=1000')).json()
  if (!a.verification.valid) throw Error('audit chain broken at ' + a.verification.brokenAt)
  return {entries: a.head.count}
})
await check('x402_supported', async () => (await (await get('/facilitator/supported')).json()).kinds?.length)
await check('mcp_tools', async () => {
  const r = await fetch(base + '/mcp', {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json, text/event-stream'}, body: JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/list'})})
  const text = await r.text()
  if (!r.ok || !/"tools"/.test(text)) throw Error('tools/list -> HTTP ' + r.status)
  return (text.match(/"name"/g) ?? []).length
})
await check('pq_keys_pinned_on_chain', async () => {
  const k = await (await get('/.well-known/attestation-keys.json')).json()
  const id = createHash('sha256').update(Buffer.from(k.mldsa65.publicKey, 'base64')).digest('hex')
  if (id !== k.mldsa65.sha256) throw Error('ML-DSA-65 key fingerprint mismatch')
  const a = await (await get('/api/attest/key-anchor')).json()
  if (!a.matchesServedKeys || !a.finalized) throw Error('key anchor does not match the served keys')
  return {mldsa65: id.slice(0, 16), anchor: a.txHash}
})
await check('latest_anchor_pq_signed', async () => {
  const a = await (await get('/api/audit?limit=1')).json()
  const last = a.anchors.find(x => x.status === 'finalized')
  const v = await (await get('/api/audit/anchors/' + last.txHash)).json()
  if (!v.matches || !v.postQuantum?.verified) throw Error('anchor or its ML-DSA-65 attestation does not verify')
  return {anchor: last.txHash, auditSeq: v.anchored.seq}
})
await check('interop_record', async () => {
  const r = await (await get('/api/interop/runs')).json()
  if (!r.recorded) throw Error('no recorded interop run')
  return r.summary
})
// The kill-switch canary: revoked on chain by its owner, so the settlement gate of its pending payment fails.
await check('badge_kill_switch', async () => {
  const k = await (await get('/api/kill-switch')).json()
  if (!k.configured) throw Error('no canary configured')
  const gate = k.pending?.gates?.find(g => g.id === 'seller_badge')
  if (k.state === 'tripped' && (gate?.pass !== false || !k.lastRun?.settlement?.blocked)) throw Error('a revoked seller is not refused')
  return {state: k.state, agent: k.canary.agentId, status: k.canary.status, sellerGate: gate?.pass, revokeTx: k.canary.revokeTx}
})
// The three lights of the header strip. The badge and the Concordium node must be up; the relayer state is reported.
await check('live_health_strip', async () => {
  const h = await (await get('/api/health')).json()
  if (!h.badge?.ok) throw Error('badge light is not green: ' + (h.badge?.error ?? h.badge?.status))
  if (!h.rpc?.ok) throw Error('Concordium node light is not green: ' + h.rpc?.error)
  return {badge: h.badge.label, rpcMs: h.rpc.ms, relayer: h.relayer.state}
})
// The Art. 12 evidence bundle, checked by the outside verifier (hash chain, Merkle root, signatures, newest anchors on chain).
await check('audit_evidence_bundle', async () => {
  const bundle = await (await get('/api/audit/export?download=0')).json()
  const v = await verifyBundle(bundle, {chainAnchors: 3})
  if (!v.ok) throw Error('bundle does not verify: ' + v.checks.filter(c => !c.pass).map(c => c.label).join('; ').slice(0, 300))
  return {entries: bundle.log.count, anchors: bundle.anchors.count, coveredThroughSeq: bundle.anchors.coveredThroughSeq, checks: v.checks.length}
})
await check('replay_ledger', async () => {
  const s = await (await get('/api/status')).json()
  if (!(s.replayLedger?.proofs > 0)) throw Error('the replay ledger is empty')
  return s.replayLedger
})
// The one-byte card check, read from the registry now (not from a constant in this repository).
await check('card_bytes_equal_on_chain_hash', async () => {
  const r = await checkCard({agentId: DALLOPAY.agentId, network: 'testnet', url: base + '/.well-known/agent-card.json'})
  if (r.verdict !== 'PASS') throw Error('x402-guard card: ' + r.code + ' ' + (r.checks.find(c => !c.pass)?.detail ?? ''))
  return {sha256: r.card.sha256, bytes: r.card.bytes}
})
// The latest paid invoice's receipt is a leaf under a Merkle root registered on Concordium.
// GET /api/invoices holds only the 25 newest invoices, and CI opens an unpaid one on every run, so paid
// invoices are taken from the records that only hold paid ones, newest first: PAID invoices in that list,
// SETTLED settlements, then the audit log's payment.settled entries (up to 1000 entries).
async function paidInvoiceIds(read) {
  const ids = []
  const add = id => { if (/^DP-[0-9a-f-]{36}$/.test(String(id ?? '')) && !ids.includes(id)) ids.push(id) }
  for (const i of await read('/api/invoices')) if (i.status === 'PAID') add(i.id)
  for (const s of await read('/api/settlements')) if (s.status === 'SETTLED') add(s.invoice)
  const {entries = []} = await read('/api/audit?limit=1000')
  for (const e of [...entries].sort((a, b) => b.seq - a.seq)) if (e.type === 'payment.settled') add(e.data?.invoice)
  return ids
}
await check('merkle_inclusion_proof', async () => {
  const ids = await paidInvoiceIds(async path => (await get(path)).json())
  if (!ids.length) throw Error('no paid invoice in the invoices, settlements or audit log')
  // The server attaches a receipt only when the invoice is PAID; the newest one with a receipt is proved.
  let paid = null, proof = null
  for (const id of ids.slice(0, 10)) {
    const p = await (await get('/api/audit/merkle-proof?id=' + id)).json()
    if (p.receipt?.invoice === id) { paid = id; proof = p; break }
  }
  if (!proof) throw Error(`none of ${Math.min(ids.length, 10)} paid invoice ids came back with a PAID receipt`)
  if (proof.entry?.type !== 'payment.settled') throw Error('the proved entry is ' + proof.entry?.type + ', not payment.settled')
  const v = await verifyProof(proof)
  if (!v.ok) throw Error('proof does not verify: ' + v.checks.filter(c => !c.pass).map(c => c.label).join('; ').slice(0, 300))
  return {invoice: paid, entry: proof.entry.seq, treeSize: proof.treeSize, anchor: proof.anchor.txHash}
})
await check('openapi_served', async () => {
  const doc = await (await get('/openapi.json')).json()
  if (doc.openapi !== '3.1.0' || Object.keys(doc.paths).length < 40) throw Error('unexpected OpenAPI document')
  return {paths: Object.keys(doc.paths).length}
})
// x402 Doctor's Concordium seller check of the standing resource (asked by the Worker at most every 30 minutes).
await check('x402_doctor_verified', async () => {
  const d = await (await get('/api/x402-doctor')).json()
  if (d.verdict !== 'verified') throw Error('x402 Doctor says ' + d.verdict + (d.error ? ' (' + d.error + ')' : ''))
  return {verdict: d.verdict, proof: d.proof, facts: d.facts, checkedAt: d.checkedAt}
})
await check('standing_x402_resource', async () => {
  const r = await fetch(base + '/x402/pay')
  const header = r.headers.get('payment-required')
  const required = header ? JSON.parse(Buffer.from(header, 'base64').toString('utf8')) : null
  if (r.status !== 402 || required?.resource?.url !== base + '/x402/pay' || !required?.extensions?.bazaar) throw Error('HTTP ' + r.status + ', resource ' + required?.resource?.url)
  const proof = await (await get('/.well-known/concordium-proof.json')).json()
  if (proof.type !== 'concordium-x402-seller-proof' || proof.payTo !== required.accepts[0].payTo) throw Error('seller proof does not match the payTo')
  return {payTo: required.accepts[0].payTo, amount: required.accepts[0].amount, sellerProof: proof.proves}
})
await check('settlements_listed', async () => (await (await get('/api/settlements')).json()).length)
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id} ${JSON.stringify(r.detail)}`)
process.exit(results.every(r => r.pass) ? 0 : 1)
