#!/usr/bin/env node
// Asks x402 Doctor (x402-doctor.fizzl.eu) for its Concordium seller check of a live x402 URL and prints
// its answer as it came: the badge verdict, each payee's outcome, and the seller ZK proof with its facts.
// Nothing is paid and nothing is written. Exit code 0 only when both the badge and the proof are verified.
//   node scripts/doctor-check.mjs [x402-url]
import { ANCHORED_CARD } from '../src/config.js'

const url = process.argv[2] ?? ANCHORED_CARD.publicUrl.replace(/\/+$/, '') + '/x402/pay'
const ENDPOINT = 'https://x402-doctor.fizzl.eu/api/v1/concordium/seller'
const short = a => typeof a === 'string' && a.length > 20 ? a.slice(0, 6) + '…' + a.slice(-4) : a
const mark = ok => ok ? '✓' : '✗'

console.log('x402 Doctor · Concordium seller check')
console.log('POST ' + ENDPOINT)
console.log('url  ' + url)
const t = Date.now()
const r = await fetch(ENDPOINT, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({url}), signal: AbortSignal.timeout(90000)})
const d = await r.json().catch(() => null)
console.log('· HTTP ' + r.status + ' in ' + ((Date.now() - t) / 1000).toFixed(1) + ' s')
if (!d) { console.log('✗ no JSON answer'); process.exit(1) }

const badge = d.badge, proof = d.proof
if (!badge) console.log('✗ badge    none: the URL did not answer HTTP 402 with a Concordium payee')
else {
  const a = badge.agent ?? {}
  console.log(mark(badge.verdict === 'verified') + ' badge    ' + badge.verdict + '  (agent #' + a.tokenId + ' on ' + a.network + ', owner ' + short(a.owner) + ')')
  for (const p of badge.payees ?? []) console.log(mark(/verified/.test(p.outcome)) + ' payTo    ' + short(p.payTo) + ' ' + p.outcome + '  (' + p.network + ')')
}
if (!proof) console.log('✗ proof    none')
else console.log(mark(proof.status === 'verified') + ' proof    ' + proof.status + '  (' + (proof.facts ?? []).join(', ') + ')')
if (proof?.summary) console.log('· ' + proof.summary)
const ok = badge?.verdict === 'verified' && proof?.status === 'verified'
console.log(ok ? 'Verified by x402 Doctor: badge and seller proof.' : 'Not verified.')
process.exit(ok ? 0 : 1)
