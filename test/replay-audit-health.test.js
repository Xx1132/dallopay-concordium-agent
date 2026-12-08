// Anti-replay paywall, strict proof checks, the Art. 12 evidence bundle and the live health strip.
// Real ed25519 / ML-DSA-65 signatures and the official facilitator rules; only the network is replaced.
import test from 'node:test'
import assert from 'node:assert/strict'
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, decodePaymentSignatureHeader, encodePaymentSignatureHeader } from '@x402/core/http'
import { testApp, addr, MERCHANT, badgeRecord } from './helpers.js'
import { requirementsFor, createPaymentPayload } from '../src/x402.js'
import { amountError, units, signedPaymentFacts, PAYMENT_ERRORS } from '../src/proof.js'
import { verifyAttestation, unb64 } from '../src/attest.js'
import { decodeAuditAnchor } from '../src/anchor.js'
import { AA } from '../src/aa.js'
import { fromHex, toHex } from '../src/util.js'
import { verifyBundle } from '../scripts/verify-audit.mjs'

const SEED = '42'.repeat(32)
const OUTSIDER = addr(42)
const post = (call, path, body = {}) => call(path, {method: 'POST', body: JSON.stringify(body)})
const hash = n => n.toString(16).padStart(64, '0')
const cbor = id => '7827' + toHex(new TextEncoder().encode(id))
const invoice = async (t, body = {amount: '0.01'}) => {
  const r = await post(t.call, '/api/invoices', body)
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()))
  return (await r.json()).invoice
}
const signedHeader = async (t, inv) => (await (await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).json()).paymentSignature
const pay = (t, inv, header) => t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': header}})
const stored = (t, id) => t.store.invoice(id)
// Payments that reached the chain (the agent's own RegisterData anchors are not payments).
const payments = t => t.chain.submitted.filter(f => f.payload.toAddress || f.payload.operations).length
/** The payer signs other terms than the invoice's but claims it accepted the invoice's requirements. */
async function signedFor(t, inv, change) {
  const real = requirementsFor(inv, t.sponsor.address)
  const payload = await createPaymentPayload({...real, ...change}, {chain: t.chain, sender: t.payer.address, signer: t.payer.signer,
    tokenDecimals: async () => 6, resource: {url: `https://agent.test/x402/invoices/${inv.id}`, mimeType: 'application/json'}})
  return encodePaymentSignatureHeader({...payload, accepted: real})
}
const proofHeader = (txHash, extra = {}) => encodePaymentSignatureHeader({x402Version: 2, payload: {transactionHash: txHash, ...extra}})
function withChainTransfers(t, transfers) {
  const status = t.chain.status
  t.chain.reads = 0
  t.chain.status = async h => {
    t.chain.reads++
    const x = transfers.find(y => y.hash === h)
    return x ? {status: x.status ?? 'finalized', outcome: x.outcome ?? 'success', sender: x.from, to: x.to, amount: x.amount, memo: x.memo, cost: '5383703', blockHashes: ['ab'.repeat(32)]} : status(h)
  }
}
async function refused(res, code) {
  const body = await res.json()
  assert.equal(res.status, 402, JSON.stringify(body))
  assert.equal(body.error, code)
  assert.equal(body.message, PAYMENT_ERRORS[code])
  assert.equal(decodePaymentRequiredHeader(res.headers.get('PAYMENT-REQUIRED')).error, code, 'the 402 header names the same error')
  return body
}

test('amounts are compared as exact integers: no floats, signs or exponents', () => {
  assert.equal(units('10000'), 10000n)
  assert.equal(units(10000n), 10000n)
  for (const bad of ['1e4', '-1', '1.0', '', ' 1', '0x10', null, undefined, {}]) assert.equal(units(bad), null, String(bad))
  assert.equal(amountError('10000', '10000'), null)
  assert.equal(amountError('9999', '10000'), 'payment_insufficient_amount')
  assert.equal(amountError('10001', '10000'), 'payment_amount_mismatch')
  assert.equal(amountError('1e4', '10000'), 'payment_amount_mismatch')
  // Beyond 2^53, where a float comparison would call these equal.
  assert.equal(amountError('9007199254740993', '9007199254740992'), 'payment_amount_mismatch')
  assert.equal(amountError('9007199254740992', '9007199254740993'), 'payment_insufficient_amount')
})

test('x402 anti-replay: a signed payment that settled one invoice is refused on the next one with 402 payment_replayed, from the ledger', async () => {
  const t = testApp()
  const a = await invoice(t), b = await invoice(t)
  const header = await signedHeader(t, a)
  const first = await pay(t, a, header)
  assert.equal(first.status, 200)
  const txHash = (await first.json()).receipt.txHash
  // The ledger holds the signed transaction (sender + nonce) and the transaction hash.
  const facts = signedPaymentFacts(decodePaymentSignatureHeader(header))
  assert.equal(t.store.proof(`nonce:${facts.sender}:${facts.nonce}`).invoice, a.id)
  assert.equal(t.store.proof('tx:' + txHash).invoice, a.id)

  // 1. The same header, unchanged, on invoice B.
  const again = await refused(await pay(t, b, header), 'payment_replayed')
  assert.equal(again.settledInvoice, a.id)
  assert.equal(again.settledTransaction, txHash)
  // 2. The attacker rewrites the unsigned `accepted` block to B's terms: still the same signed transaction.
  const edited = decodePaymentSignatureHeader(header)
  edited.accepted = requirementsFor(stored(t, b.id), t.sponsor.address)
  await refused(await pay(t, b, encodePaymentSignatureHeader(edited)), 'payment_replayed')
  // 3. The public facilitator endpoint refuses it too.
  const viaFacilitator = await post(t.call, '/facilitator/settle', {paymentPayload: edited, paymentRequirements: edited.accepted})
  assert.equal(viaFacilitator.status, 402)
  assert.equal((await viaFacilitator.json()).errorReason, 'payment_replayed')
  // 4. Its transaction hash, presented as a proof for B.
  await refused(await pay(t, b, proofHeader(txHash)), 'payment_replayed')

  assert.equal(payments(t), 1, 'only the first payment ever reached the chain')
  assert.equal(stored(t, b.id).status, 'OPEN')
  await t.settle()
  const audit = await (await t.call('/api/audit')).json()
  assert.equal(audit.entries.filter(e => e.type === 'payment.replay_blocked').length, 4)
  assert.equal(audit.verification.valid, true)
  // The same header on the invoice it paid is idempotent: the original receipt, nothing new.
  const same = await pay(t, a, header)
  assert.equal(same.status, 200)
  assert.equal((await same.json()).receipt.txHash, txHash)
  t.close()
})

test('x402 strict checks: wrong recipient, underpayment, overpayment and wrong asset each get their own 402 code before anything is sponsored', async () => {
  const t = testApp({payerTokens: {TUSD: {units: 5_000_000n, decimals: 6}}})
  const inv = await invoice(t, {amount: '0.05'})
  const wrongTo = await refused(await pay(t, inv, await signedFor(t, inv, {payTo: addr(9)})), 'payment_wrong_recipient')
  assert.ok(wrongTo.checks.find(c => c.id === 'recipient_is_payTo' && !c.pass))
  const under = await refused(await pay(t, inv, await signedFor(t, inv, {amount: '49999'})), 'payment_insufficient_amount')
  assert.equal(under.checks.find(c => c.id === 'amount_exact').detail, '49999 vs 50000')
  await refused(await pay(t, inv, await signedFor(t, inv, {amount: '50001'})), 'payment_amount_mismatch')
  const token = await invoice(t, {amount: '10000', asset: 'TUSD'})
  await refused(await pay(t, token, await signedFor(t, token, {asset: 'CCD'})), 'payment_wrong_asset')
  await refused(await pay(t, token, await signedFor(t, token, {amount: '9999'})), 'payment_insufficient_amount')
  assert.equal(t.chain.submitted.length, 0, 'nothing was sponsored or submitted')
  assert.equal(stored(t, inv.id).status, 'OPEN')
  assert.equal(t.store.proofCount(), 0, 'a refused signature is not recorded as spent')
  // The honest payment still goes through afterwards.
  assert.equal((await pay(t, inv, await signedHeader(t, inv))).status, 200)
  const audit = await (await t.call('/api/audit')).json()
  assert.deepEqual(audit.entries.filter(e => e.type === 'payment.rejected').map(e => e.data.reason),
    ['payment_wrong_recipient', 'payment_insufficient_amount', 'payment_amount_mismatch', 'payment_wrong_asset', 'payment_insufficient_amount'])
  t.close()
})

test('x402 proof by transaction hash: sender, recipient, exact amount and memo are checked on chain; one transaction settles one invoice', async () => {
  const t = testApp()
  const a = await invoice(t), b = await invoice(t)
  withChainTransfers(t, [
    {hash: hash(1), from: OUTSIDER, to: addr(9), amount: '10000', memo: cbor(a.id)},
    {hash: hash(2), from: OUTSIDER, to: MERCHANT, amount: '9999', memo: cbor(a.id)},
    {hash: hash(3), from: OUTSIDER, to: MERCHANT, amount: '10001', memo: cbor(a.id)},
    {hash: hash(4), from: OUTSIDER, to: MERCHANT, amount: '10000', memo: cbor(b.id)},
    {hash: hash(5), from: MERCHANT, to: MERCHANT, amount: '10000', memo: cbor(a.id)},
    {hash: hash(6), from: OUTSIDER, to: MERCHANT, amount: '10000', memo: cbor(a.id), status: 'committed'},
    {hash: hash(7), from: OUTSIDER, to: MERCHANT, amount: '10000', memo: cbor(a.id), outcome: 'reject'},
    {hash: hash(8), from: OUTSIDER, to: MERCHANT, amount: '10000', memo: cbor(a.id)}
  ])
  for (const [n, code, failed] of [[1, 'payment_wrong_recipient', 'recipient_is_payTo'], [2, 'payment_insufficient_amount', 'amount_exact'], [3, 'payment_amount_mismatch', 'amount_exact'],
    [4, 'payment_wrong_invoice', 'memo_is_invoice'], [5, 'payment_wrong_sender', 'payer_is_not_payee'], [6, 'payment_not_finalized', 'finalized'], [7, 'payment_failed_on_chain', 'success']]) {
    const body = await refused(await pay(t, a, proofHeader(hash(n))), code)
    assert.ok(body.checks.find(c => c.id === failed && !c.pass), failed)
    assert.equal(body.transaction, hash(n))
  }
  // The proof names a payer that is not the on-chain sender.
  await refused(await pay(t, a, proofHeader(hash(8), {payer: addr(77)})), 'payment_wrong_sender')
  await refused(await pay(t, a, proofHeader('not-a-hash')), 'payment_proof_malformed')
  assert.equal(stored(t, a.id).status, 'OPEN')
  assert.equal(t.store.proofCount(), 0)

  const paid = await pay(t, a, proofHeader(hash(8), {payer: OUTSIDER}))
  const body = await paid.json()
  assert.equal(paid.status, 200, JSON.stringify(body))
  assert.equal(body.receipt.payer, OUTSIDER)
  assert.equal(decodePaymentResponseHeader(paid.headers.get('PAYMENT-RESPONSE')).transaction, hash(8))
  assert.equal(t.chain.submitted.length, 0, 'DalloPay signed nothing; the payer did')

  // The same transaction on the twin invoice: refused from the ledger, without a chain read.
  const reads = t.chain.reads
  const replay = await refused(await pay(t, b, proofHeader(hash(8))), 'payment_replayed')
  assert.equal(replay.settledInvoice, a.id)
  assert.equal(t.chain.reads, reads, 'no chain read for a reused hash')
  // The older route answers the same way under its own name.
  const direct = await post(t.call, `/api/invoices/${b.id}/direct`, {txHash: hash(8)})
  assert.equal(direct.status, 409)
  const d = await direct.json()
  assert.equal(d.error, 'tx_already_used')
  assert.equal(d.paymentError, 'payment_replayed')
  // And a mismatch on that route now says which payment error it is.
  const short = await (await post(t.call, `/api/invoices/${b.id}/direct`, {txHash: hash(2)})).json()
  assert.equal(short.error, 'direct_payment_mismatch')
  assert.equal(short.paymentError, 'payment_insufficient_amount')
  t.close()
})

test('replay ledger: a proof key belongs to one invoice, survives a restart of the store, and old payments are in it', async () => {
  const t = testApp()
  assert.equal(t.store.claimProofs(['tx:' + hash(1), 'nonce:x:1'], {invoice: 'DP-a', method: 'test'}), null)
  assert.equal(t.store.claimProofs(['tx:' + hash(1)], {invoice: 'DP-a', method: 'test'}), null, 'the holder may claim again')
  assert.equal(t.store.claimProofs(['tx:' + hash(2), 'nonce:x:1'], {invoice: 'DP-b', method: 'test'}).invoice, 'DP-a')
  assert.equal(t.store.proof('tx:' + hash(2)), null, 'a refused claim records none of its keys')
  t.store.releaseProofs(['nonce:x:1'], 'DP-b')
  assert.equal(t.store.proof('nonce:x:1').invoice, 'DP-a', 'only the holder can release')
  // A payment recorded before the ledger existed is picked up when the store starts.
  const {createStore} = await import('../src/store.js')
  const inv = await invoice(t)
  t.store.sql.all("UPDATE invoices SET status='PAID', tx_hash=?, payer=?, settled=1 WHERE id=?", hash(9), OUTSIDER, inv.id)
  const restarted = createStore(t.store.sql)
  assert.equal(restarted.proof('tx:' + hash(9)).invoice, inv.id)
  assert.equal(restarted.proof('tx:' + hash(1)).invoice, 'DP-a')
  t.close()
})

test('replay demo: three real attempts on a fresh invoice are refused with their own codes; nothing is submitted and the buyer can still pay', async () => {
  const t = testApp()
  const none = await post(t.call, '/api/demo/replay')
  assert.equal(none.status, 409)
  assert.equal((await none.json()).error, 'nothing_to_replay')
  const a = await invoice(t, {amount: '0.02'})
  assert.equal((await pay(t, a, await signedHeader(t, a))).status, 200)
  const res = await post(t.call, '/api/demo/replay')
  const d = await res.json()
  assert.equal(res.status, 200, JSON.stringify(d))
  assert.equal(d.original.invoice, a.id)
  assert.deepEqual(d.attempts.map(x => [x.http, x.error]), [[402, 'payment_replayed'], [402, 'payment_insufficient_amount'], [402, 'payment_wrong_recipient']])
  assert.equal(d.allBlocked, true)
  assert.equal(d.attempts[0].settledInvoice, a.id)
  assert.equal(d.target.statusAfter, 'OPEN')
  assert.equal(d.target.amountDisplay, '0.02 CCD', 'the fresh invoice has the terms of the settled one')
  assert.equal(payments(t), 1, 'only the original payment is on chain')
  assert.ok(d.attempts.every(x => Number.isInteger(x.audit)), 'each refusal is in the audit log')
  // The demo reserved no nonce and spent no signature: the buyer pays the fresh invoice normally.
  const target = stored(t, d.target.invoice)
  assert.equal((await pay(t, target, await signedHeader(t, target))).status, 200)
  assert.equal(payments(t), 2)
  t.close()
})

test('audit export: one bundle with the hash chain, RegisterData anchors, explorer links and ML-DSA-65 signatures; an outside verifier accepts it and catches tampering', async () => {
  const t = testApp({extra: {attestationSeed: SEED}})
  for (const amount of ['0.01', '0.02']) {
    const inv = await invoice(t, {amount})
    assert.equal((await pay(t, inv, await signedHeader(t, inv))).status, 200)
    await t.settle()
  }
  await t.app.api.anchorAttestationKeys()
  const res = await t.call('/api/audit/export')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-disposition'), /^attachment; filename="dallopay-audit-evidence-seq\d+\.json"$/)
  const bundle = await res.json()
  assert.equal(bundle.type, 'dallopay.audit-evidence-bundle.v1')
  assert.equal(bundle.log.verification.valid, true)
  assert.equal(bundle.log.entries.length, bundle.log.count)
  assert.equal(bundle.anchors.count, 2)
  for (const a of bundle.anchors.list) {
    assert.match(a.explorer, /^https:\/\/ccdexplorer\.io\/testnet\/transaction\/[0-9a-f]{64}$/)
    const d = decodeAuditAnchor(a.registerDataHex)
    assert.equal(d.head, bundle.log.entries[a.auditSeq - 1].hash, 'the anchor names the head of its log prefix')
    assert.equal(a.attestation.statement.registerDataHex, a.registerDataHex)
  }
  assert.deepEqual({...bundle.anchors.latestOnChainCheck, checkedAt: null, txHash: null}, {txHash: null, recomputedFromEntries: true, checkedAt: null, source: 'https://wallet-proxy.testnet.concordium.com',
    finalized: true, sender: t.sponsor.address, registerDataMatches: true})
  // The signed manifest verifies with the keys in the bundle, post-quantum and classical.
  const keys = {mldsa65PublicKey: unb64(bundle.signatures.keys.mldsa65.publicKey), ed25519PublicKey: fromHex(bundle.signatures.keys.ed25519.publicKey)}
  assert.deepEqual(verifyAttestation(bundle.signatures.manifest, keys), {mldsa65: true, ed25519: true, verified: true})
  assert.equal(bundle.signatures.manifest.statement.lastSeq, bundle.log.entries.at(-1).seq)
  // Same log, same manifest signature (signed once per head); inline view has no download header.
  const inline = await t.call('/api/audit/export?download=0')
  assert.equal(inline.headers.get('content-disposition'), null)
  assert.deepEqual((await inline.json()).signatures.manifest.signatures, bundle.signatures.manifest.signatures)

  // The outside verifier (Node crypto only, no DalloPay code) with the chain read from this test chain.
  const readTx = h => t.chain.status(h)
  const good = await verifyBundle(bundle, {readTx})
  assert.equal(good.ok, true, JSON.stringify(good.checks.filter(c => !c.pass)))
  assert.ok(good.checks.length >= 12)
  const copy = () => JSON.parse(JSON.stringify(bundle))
  // An edited entry breaks the chain; a re-hashed forgery breaks the manifest and the anchors.
  const edited = copy(); edited.log.entries[1].data.amount = '1'
  assert.equal((await verifyBundle(edited, {readTx})).ok, false)
  const removed = copy(); removed.log.entries.pop()
  assert.equal((await verifyBundle(removed, {readTx})).ok, false)
  const forgedSig = copy(); forgedSig.signatures.manifest.statement.entries += 1
  assert.equal((await verifyBundle(forgedSig, {readTx})).ok, false)
  const otherAnchor = copy(); otherAnchor.anchors.list[0].registerDataHex = otherAnchor.anchors.list[1].registerDataHex
  assert.equal((await verifyBundle(otherAnchor, {readTx})).ok, false)
  // The chain disagreeing with the bundle is caught too.
  t.chain.tamper(bundle.anchors.list[1].txHash, {registeredData: 'ff' + bundle.anchors.list[1].registerDataHex.slice(2)})
  assert.equal((await verifyBundle(bundle, {readTx})).ok, false)
  assert.equal((await (await t.call('/api/audit/export')).json()).anchors.latestOnChainCheck.registerDataMatches, false)
  t.close()
})

test('live health: badge, Concordium node and cross-chain relayer are three separate live checks', async () => {
  const up = {evm: {call: async m => m === 'eth_blockNumber' ? '0x2a' : null}, solana: {call: async () => 777}, aa: {rpc: async () => [AA.entryPoint]}}
  const app = (over = {}, record) => testApp({record, extra: {attestationSeed: SEED, healthTtlMs: 0, ...up, ...over}})
  let t = app()
  const res = await t.call('/api/health')
  const h = await res.json()
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(h.overall, 'ok')
  assert.equal(h.badge.label, 'Agent #1776 Badge Valid')
  assert.equal(h.badge.ok, true)
  assert.equal(h.rpc.ok, true)
  assert.equal(h.rpc.label, 'Testnet RPC')
  assert.deepEqual([h.relayer.label, h.relayer.state, h.relayer.baseSepolia.block, h.relayer.solanaDevnet.slot, h.relayer.bundler.ok], ['Cross-Chain Relayer', 'ok', 42, 777, true])
  t.close()

  t = app({}, () => badgeRecord({status: 'Revoked', verified: false}))
  const revoked = await (await t.call('/api/health')).json()
  assert.equal(revoked.badge.ok, false)
  assert.equal(revoked.badge.label, 'Agent #1776 Badge Revoked')
  assert.equal(revoked.overall, 'down')
  assert.equal(revoked.relayer.ok, true, 'the other lights are independent')
  t.close()

  t = app({solana: {call: async () => { throw Error('Solana getSlot (api.devnet.solana.com): HTTP 403') }}})
  const degraded = await (await t.call('/api/health')).json()
  assert.equal(degraded.relayer.state, 'degraded')
  assert.equal(degraded.relayer.ok, false)
  assert.match(degraded.relayer.solanaDevnet.error, /403/)
  assert.equal(degraded.relayer.baseSepolia.ok, true)
  assert.equal(degraded.overall, 'degraded')
  t.close()

  t = app()
  t.chain.network = async () => { throw Error('Unexpected Concordium genesis block 00') }
  const noNode = await (await t.call('/api/health')).json()
  assert.equal(noNode.rpc.ok, false)
  assert.equal(noNode.overall, 'down')
  assert.equal(noNode.badge.ok, true)
  // An operator halt shows in the same answer.
  t.close()
  t = testApp({adminToken: 'secret', extra: {attestationSeed: SEED, healthTtlMs: 60000, ...up}})
  assert.equal((await (await t.call('/api/health')).json()).cached, false)
  assert.equal((await (await t.call('/api/health')).json()).cached, true, 'answers are cached so the page cannot hammer the registry')
  t.close()
})
