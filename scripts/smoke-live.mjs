// Live smoke check of a deployment, GET only (no keys, no transactions). Used by CI every 6 hours.
//   AGENT_URL=https://… node scripts/smoke-live.mjs
import { createHash } from 'node:crypto'
import { ANCHORED_CARD, DALLOPAY, TESTNET } from '../src/config.js'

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

for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id} ${JSON.stringify(r.detail)}`)
process.exit(results.every(r => r.pass) ? 0 : 1)
