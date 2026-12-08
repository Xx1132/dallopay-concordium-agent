// Ecosystem interop run: DalloPay's buyer agent (#1981) checks other teams' live x402 sellers on
// Concordium testnet with its Pre-flight Guard (src/interop.js), pays the ones that pass, and refuses
// the rest before signing. Every result is recorded in docs/proof/ecosystem-interop.json and
// src/interop-record.js (served at /api/interop/runs). The key comes from a file and is never printed.
//
//   PAYER_KEY_FILE=… PAYER_ADDRESS=… [MAX_CCD=2] node scripts/interop-run.mjs [--check-only]
import { readFileSync, writeFileSync } from 'node:fs'
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs'
import { payX402, pltInfo } from '../src/x402.js'
import { createChain } from '../src/chain.js'
import { loadAccount } from '../src/keys.js'
import { checkMandate, DEFAULT_MANDATE } from '../src/mandate.js'
import { resolveBadge } from '../src/registry.js'
import { guardSeller } from '../src/interop.js'
import { TESTNET, txUrl } from '../src/config.js'

const checkOnly = process.argv.includes('--check-only')
const maxMicro = BigInt(Math.round(Number(process.env.MAX_CCD ?? '2') * 1e6))
// The interop mandate raises the per-purchase cap for this recorded run only (the live demo keeps 0.05 CCD).
const mandate = {...DEFAULT_MANDATE, assets: {...DEFAULT_MANDATE.assets, CCD: maxMicro}, dailyMicroCcd: 5_000_000n}
const QA = {question: 'Discuss the role of cooperative federalism in strengthening Indian democracy.', answer: 'Cooperative federalism lets the Union and the States share decisions through the GST Council, NITI Aayog and inter-state councils, which balances national goals with regional needs.', marks: 10, mode: 'cloud'}
export const SELLERS = [
  {id: 'cleartopay', name: 'Clear to Pay', url: 'https://cleartopay-concordium.vercel.app/api/preclear?order=2'},
  {id: 'mainsmarker', name: 'MainsMarker', url: 'https://mainsmarker.sites.tab.bot/x402/review', method: 'POST', body: JSON.stringify(QA)},
  {id: 'veriflow', name: 'VeriFlow', url: 'https://veriflow-yrhp.onrender.com/signal/BTC'},
  {id: 'oraclescout', name: 'Oracle Scout', url: 'https://web-gilt-phi-11.vercel.app/api/packs/rehearsal-btc-150k'},
  {id: 'vet402', name: 'vet402 /judge', url: 'https://vet402-concordium.fly.dev/judge?badge=4iuMKkWLJSJo2LqKneemPoeNoSeUhTm8RckaXzfZ94De1Bi6Sc'},
  {id: 'vet402-s3', name: 'vet402 S3 (built to take payment and deliver nothing)', url: 'https://vet402-concordium.fly.dev/s3/resource'},
  {id: 'payonce', name: 'PayOnce check_payee', url: 'https://payonce-api-n98a.onrender.com/api/x402/check-payee?payee=3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe&name=DalloPay'},
  {id: 'apix', name: 'APIX Verifier', url: 'https://apix-verifier.vercel.app/verify', method: 'POST', body: JSON.stringify({repo: 'https://github.com/Xx1132/dallopay-concordium-agent'})},
  {id: 'kira', name: 'Kira Verified', url: 'https://kira-verified.aditzgraha.workers.dev/hire', method: 'POST', body: '{}'},
  {id: 'proxid', name: 'ProxID', url: 'https://proxid-psi.vercel.app/api/v1/payments/protected-resource'}
]

const payer = loadAccount(readFileSync(process.env.PAYER_KEY_FILE, 'utf8'), process.env.PAYER_ADDRESS)
const chain = createChain({grpcClient: new ConcordiumGRPCNodeClient(TESTNET.grpc.host, TESTNET.grpc.port, credentials.createSsl(), {timeout: 15000})})
const started = new Date().toISOString()
const only = process.env.ONLY ? process.env.ONLY.split(',') : null
let previous = null
try { previous = JSON.parse(readFileSync('docs/proof/ecosystem-interop.json', 'utf8')) } catch {}
const rows = []
for (const s of SELLERS) {
  if (only && !only.includes(s.id)) { const old = previous?.rows?.find(r => r.id === s.id); if (old) rows.push(old); continue }
  const init = s.method === 'POST' ? {method: 'POST', body: s.body, headers: {'content-type': 'application/json'}} : {}
  const guard = await guardSeller(s.url, {method: s.method ?? 'GET', body: s.body, sender: payer.address, mandate, resolve: resolveBadge})
  const row = {id: s.id, seller: s.name, url: s.url, method: s.method ?? 'GET', agent: guard.agent, verdict: guard.verdict, identity: guard.identity, budget: guard.budget,
    code: guard.code, reason: guard.reason, failed: guard.checks.filter(c => !c.pass).map(c => ({id: c.id, detail: c.detail})), requirements: guard.requirements, checkedAt: guard.checkedAt, payment: null}
  if (guard.verdict === 'PASS' && !checkOnly) {
    try {
      const steps = []
      // Pay only on the same terms the guard checked: same payTo, and still within the mandate.
      const result = await payX402(s.url, {chain, sender: payer.address, signer: payer.signer, tokenDecimals: async id => (await pltInfo(id)).decimals}, {init, log: x => steps.push(x),
        mandate: async req => { const m = checkMandate(req, {sender: payer.address, mandate}); const same = req.payTo === guard.requirements.payTo
          return {ok: m.ok && same, code: m.code ?? (same ? null : 'payto_changed'), checks: [...m.checks, {id: 'payto_as_checked', pass: same, detail: req.payTo}]} }})
      const tx = result.paymentResponse?.transaction ?? null
      if (!tx) chain.releaseNonce(payer.address) // nothing was submitted: the next purchase reuses this nonce
      const fin = tx ? await chain.waitFinal(tx, 120000).catch(e => ({status: 'unknown', error: e.message})) : null
      row.payment = {httpStatus: result.status, refusedBeforeSigning: !!result.refusedBeforeSigning, transaction: tx, explorer: tx ? txUrl(tx) : null,
        finalized: fin?.status === 'finalized', outcome: fin?.outcome ?? null, amountMicroCcd: fin?.amount ?? null, recipient: fin?.recipient ?? null, sponsor: fin?.sponsor ?? result.requirements?.extra?.feePayer ?? null,
        delivered: typeof result.body === 'string' ? result.body.slice(0, 600) : JSON.stringify(result.body ?? null).slice(0, 600)}
    } catch (e) { row.payment = {error: e.message.slice(0, 300)} }
  }
  rows.push(row)
  console.log(JSON.stringify({seller: s.id, verdict: row.verdict, identity: row.identity, code: row.code, tx: row.payment?.transaction ?? null, finalized: row.payment?.finalized ?? null, error: row.payment?.error ?? null}))
}
const record = {recorded: true, started: only && previous?.started ? previous.started : started, rerun: only ? {sellers: only, at: started} : undefined, finished: new Date().toISOString(), buyer: {agentId: 1981, account: payer.address, badge: 'JyP9XTHwmUdR351SmmuCC'},
  mandate: {perPurchaseMicroCcd: mandate.assets.CCD.toString(), dailyMicroCcd: mandate.dailyMicroCcd.toString(), requireSponsor: mandate.requireSponsor, note: 'raised from the live demo’s 0.05 CCD for this recorded run'},
  sellerList: 'other teams’ live x402 sellers on Concordium testnet with a public paid route (list after VeriFlow’s 5 Dec 2026 census, re-checked live by DalloPay)',
  summary: {checked: rows.length, passed: rows.filter(r => r.verdict === 'PASS').length, paid: rows.filter(r => r.payment?.finalized).length, refused: rows.filter(r => r.verdict === 'BLOCK').length},
  rows}
writeFileSync('docs/proof/ecosystem-interop.json', JSON.stringify(record, null, 1) + '\n')
writeFileSync('src/interop-record.js', `// Written by scripts/interop-run.mjs: the last recorded run of DalloPay's buyer agent (#1981) against
// other teams' live x402 sellers on Concordium testnet. Served at /api/interop/runs.
export const INTEROP_RECORD = ${JSON.stringify(record, null, 1)}\n`)
console.log(JSON.stringify(record.summary))
process.exit(0)
