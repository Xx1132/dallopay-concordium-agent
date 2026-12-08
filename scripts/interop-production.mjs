#!/usr/bin/env node
// Records the production interop evidence, read-only in both directions (nothing is paid):
//  1. x402-guard (packages/guard) run against x402 Doctor, a production x402 service whose agent badge
//     (#5120) is in the Concordium mainnet registry;
//  2. x402 Doctor's own free checks (its public MCP tools) run against a live DalloPay invoice and badge.
// Writes src/interop-production.js (served in /api/interop/runs) and docs/proof/x402-doctor-interop.json.
//   node scripts/interop-production.mjs [agent-base-url]
import { writeFileSync } from 'node:fs'
import { checkEndpoint, checkCard } from '../packages/guard/x402-guard.mjs'
import { DALLOPAY, ANCHORED_CARD } from '../src/config.js'

const AGENT = (process.argv[2] ?? ANCHORED_CARD.publicUrl).replace(/\/+$/, '')
const DOCTOR = 'https://x402-doctor.fizzl.eu'
const DOCTOR_PAID = DOCTOR + '/api/v1/preflight?url=https%3A%2F%2Fexample.com'
let id = 0
async function doctorTool(name, args) {
  const r = await fetch(DOCTOR + '/mcp', {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json, text/event-stream'}, signal: AbortSignal.timeout(60000),
    body: JSON.stringify({jsonrpc: '2.0', id: ++id, method: 'tools/call', params: {name, arguments: args}})})
  const raw = await r.text()
  const body = JSON.parse(raw.includes('data:') ? raw.split(/^data:/m).pop() : raw)
  if (body.error) return {tool: name, arguments: args, error: body.error.message}
  const text = body.result?.content?.find(c => c.type === 'text')?.text
  let parsed = body.result?.structuredContent ?? null
  if (!parsed) { try { parsed = JSON.parse(text) } catch { parsed = text } }
  return {tool: name, arguments: args, isError: !!body.result?.isError, result: parsed}
}

// 1. Our guard on their production endpoint, and the one-byte card check of their mainnet badge.
const guard = await checkEndpoint(DOCTOR_PAID)
const card = await checkCard({agentId: 5120, network: 'mainnet'})
console.log('x402-guard on x402 Doctor:', guard.verdict, '| card check #5120 mainnet:', card.verdict)

// 2. Their checks of us, on the standing x402 resource: the Concordium seller check (REST), then the free MCP tools.
const target = AGENT + '/x402/pay'
const theirs = []
{
  const r = await fetch(DOCTOR + '/api/v1/concordium/seller', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({url: target}), signal: AbortSignal.timeout(90000)})
  const result = await r.json()
  theirs.push({tool: 'POST /api/v1/concordium/seller', arguments: {url: target}, http: r.status, result})
  console.log('concordium/seller ->', JSON.stringify({badge: result.badge?.verdict, proof: result.proof?.status, facts: result.proof?.facts}))
}
// The seller check above already holds the badge verdict and each payTo's outcome; the quick check adds the protocol.
for (const [tool, args] of [['x402_quick_check', {url: target}]]) {
  const r = await doctorTool(tool, args)
  theirs.push(r)
  console.log(tool, '->', JSON.stringify(r.result ?? r.error).slice(0, 400))
}

const slim = c => ({id: c.id, pass: c.pass, detail: c.detail})
const record = {
  recorded: true, at: new Date().toISOString(), readOnly: 'Checks only, in both directions. Nothing was signed or paid, and no mainnet transaction was sent.',
  services: [{
    id: 'x402-doctor', name: 'x402 Doctor', operator: 'Fizzl', site: DOCTOR, checkedUrl: DOCTOR_PAID,
    agent: guard.agent && {agentId: guard.agent.agentId, network: guard.agent.network, registry: guard.agent.registry, badge: guard.agent.badge, status: guard.agent.status, owner: guard.agent.owner},
    guard: {tool: 'x402-guard ' + guard.version, verdict: guard.verdict, code: guard.code, checkedAt: guard.checkedAt, checks: guard.checks.map(slim),
      card: guard.card, vouched: guard.payable.map(o => ({network: o.network, asset: o.asset, amount: o.amount, payTo: o.payTo, by: o.by})), optionsRead: guard.options.length, warnings: guard.warnings},
    cardCheck: {verdict: card.verdict, sha256: card.card.sha256, onChain: card.agent?.metadataHash ?? null, bytes: card.card.bytes, url: card.card.url},
    paid: false, whyNotPaid: 'x402 Doctor sells on mainnet networks (USDC on Base and others) and offers no Concordium testnet option; DalloPay’s buyer agent holds test funds only. The identity checks are what this record is about.',
    theirChecksOfDalloPay: {target, badge: DALLOPAY.badge, via: DOCTOR + '/api/v1/concordium/seller and ' + DOCTOR + '/mcp (free tools)', results: theirs}
  }]
}
writeFileSync(new URL('../src/interop-production.js', import.meta.url), `// Written by scripts/interop-production.mjs: x402-guard run against a production x402 service whose agent
// badge is on Concordium mainnet, and that service's own free checks of DalloPay's seller. Read-only in
// both directions; nothing was paid. Served inside /api/interop/runs as \`production\`.
export const PRODUCTION_INTEROP = ${JSON.stringify(record, null, 1)}
`)
writeFileSync(new URL('../docs/proof/x402-doctor-interop.json', import.meta.url), JSON.stringify({...record, guardFull: guard, cardCheckFull: card}, null, 2) + '\n')
console.log('written: src/interop-production.js, docs/proof/x402-doctor-interop.json')
