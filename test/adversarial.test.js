// Attack bench: each test is something a hostile payer, merchant or relay could send, and checks that
// the agent refuses it and that nothing reaches the chain (t.chain.submitted stays empty). Real ed25519
// signatures and the official @x402/concordium facilitator rules; only the network is replaced.
import test from 'node:test'
import assert from 'node:assert/strict'
import { decodePaymentSignatureHeader, encodePaymentSignatureHeader } from '@x402/core/http'
import { testApp, fakePlt, addr } from './helpers.js'
import { requirementsFor, createPaymentPayload } from '../src/x402.js'

const post = (call, path, body) => call(path, {method: 'POST', body: JSON.stringify(body)})
const invoice = async (t, body = {amount: '0.01'}) => {
  const r = await post(t.call, '/api/invoices', body)
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()))
  return (await r.json()).invoice
}
const signed = async (t, inv) => decodePaymentSignatureHeader((await (await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).json()).paymentSignature)
const send = (t, inv, payload) => t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': encodePaymentSignatureHeader(payload)}})
const refused = async (res, t, status = 402) => {
  const body = await res.json()
  assert.equal(res.status, status, JSON.stringify(body))
  assert.equal(t.chain.submitted.length, 0, 'nothing was submitted')
  return body
}
/** The payer signs a transaction for other terms but claims it accepted the invoice's requirements. */
async function signedFor(t, inv, change) {
  const real = requirementsFor(inv, t.sponsor.address)
  const payload = await createPaymentPayload({...real, ...change}, {chain: t.chain, sender: t.payer.address, signer: t.payer.signer,
    tokenDecimals: async () => 6, resource: {url: `https://agent.test/x402/invoices/${inv.id}`, mimeType: 'application/json'}})
  return {...payload, accepted: real}
}

test('attack: amount edited after signing breaks the sender signature', async () => {
  const t = testApp()
  const inv = await invoice(t, {amount: '0.05'})
  const p = await signed(t, inv)
  p.payload.signedTransaction.payload.amount = '1'
  await refused(await send(t, inv, p), t)
  t.close()
})

test('attack: recipient swapped after signing breaks the sender signature', async () => {
  const t = testApp()
  const inv = await invoice(t)
  const p = await signed(t, inv)
  p.payload.signedTransaction.payload.toAddress = addr(9)
  await refused(await send(t, inv, p), t)
  t.close()
})

test('attack: a forged sender signature is refused', async () => {
  const t = testApp()
  const inv = await invoice(t)
  const p = await signed(t, inv)
  const sig = p.payload.signedTransaction.signatures.sender[0][0]
  p.payload.signedTransaction.signatures.sender[0][0] = (sig[0] === '0' ? '1' : '0') + sig.slice(1)
  await refused(await send(t, inv, p), t)
  t.close()
})

test('attack: payer signs a transfer to its own address but claims the invoice terms', async () => {
  const t = testApp()
  const inv = await invoice(t)
  await refused(await send(t, inv, await signedFor(t, inv, {payTo: addr(9)})), t)
  t.close()
})

test('attack: payer underpays by signing a smaller amount but claims the invoice terms', async () => {
  const t = testApp()
  const inv = await invoice(t, {amount: '0.05'})
  await refused(await send(t, inv, await signedFor(t, inv, {amount: '1'})), t)
  t.close()
})

test('attack: a PLT invoice paid with a CCD transfer of the same units is refused', async () => {
  const t = testApp({payerTokens: {TUSD: {units: 5_000_000n, decimals: 6}}})
  const inv = await invoice(t, {amount: '10000', asset: 'TUSD'})
  await refused(await send(t, inv, await signedFor(t, inv, {asset: 'CCD'})), t)
  t.close()
})

test('attack: a transaction sponsored by someone else cannot draw on DalloPay as sponsor', async () => {
  const t = testApp()
  const inv = await invoice(t)
  await refused(await send(t, inv, await signedFor(t, inv, {extra: {...requirementsFor(inv, t.sponsor.address).extra, feePayer: addr(9)}})), t)
  t.close()
})

test('attack: an expired invoice cannot be paid even with a valid signature', async () => {
  const t = testApp()
  const inv = await invoice(t)
  const p = await signed(t, inv)
  t.store.sql.all('UPDATE invoices SET expires=? WHERE id=?', 1, inv.id)
  const r = await t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': encodePaymentSignatureHeader(p)}})
  assert.ok(r.status >= 400 && r.status !== 200, String(r.status))
  assert.equal(t.chain.submitted.length, 0)
  t.close()
})

test('attack: two different valid signatures raced at one invoice settle it exactly once', async () => {
  const t = testApp()
  // Like the deployed chain client, hand out a fresh nonce per signature so the two are distinct.
  let next = 1n
  t.chain.reserveNonce = async () => next++
  const inv = await invoice(t)
  const a = await signed(t, inv), b = await signed(t, inv)
  assert.notEqual(a.payload.signedTransaction.header.nonce, b.payload.signedTransaction.header.nonce, 'two distinct transactions')
  const [ra, rb] = await Promise.all([send(t, inv, a), send(t, inv, b)])
  const statuses = [ra.status, rb.status].sort()
  assert.equal(statuses.filter(s => s === 200).length >= 1, true, JSON.stringify(statuses))
  assert.equal(t.chain.submitted.length, 1, 'only one transaction reached the chain')
  const bodies = await Promise.all([ra.json(), rb.json()])
  const paidTx = new Set(bodies.filter(b => b.receipt).map(b => b.receipt.txHash))
  assert.equal(paidTx.size, 1, 'every success names the same transaction')
  t.close()
})

test('attack: a signature for one invoice cannot pay a second invoice with identical terms', async () => {
  const t = testApp()
  const a = await invoice(t), b = await invoice(t)
  await refused(await send(t, b, await signed(t, a)), t)
  t.close()
})

test('demo payer: pays EUDemo up to 1 EUDemo, refuses more and refuses other PLTs', async () => {
  const tokens = {EUDemo: {decimals: 6, paused: false}, TUSD: {decimals: 6, paused: false}}
  const t = testApp({plt: fakePlt(tokens), payerTokens: {EUDemo: {units: 5_000_000n, decimals: 6}, TUSD: {units: 5_000_000n, decimals: 6}}})
  const ok = await invoice(t, {amount: '250000', asset: 'EUDemo'})
  const p = await signed(t, ok)
  const paid = await send(t, ok, p)
  const body = await paid.json()
  assert.equal(paid.status, 200, JSON.stringify(body))
  assert.equal(body.receipt.asset, 'EUDemo')
  assert.equal(body.receipt.payerFeeMicroCcd, '0')
  for (const over of [{amount: '1000001', asset: 'EUDemo'}, {amount: '10', asset: 'TUSD'}]) {
    const inv = await invoice(t, over)
    const r = await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})
    assert.equal(r.status, 400)
    assert.equal((await r.json()).error, 'demo_limit')
  }
  assert.equal(t.chain.submitted.length, 1)
  t.close()
})

test('kill switch: the operator halts the agent; invoices, demo signatures, x402 settlement and the facilitator all stop', async () => {
  const t = testApp({adminToken: 'op-token'})
  const inv = await invoice(t)
  const p = await signed(t, inv)
  const halt = (body, auth = 'Bearer op-token') => t.call('/api/admin/halt', {method: 'PUT', headers: {authorization: auth}, body: JSON.stringify(body)})
  assert.equal((await halt({halted: true}, 'Bearer wrong')).status, 401)
  const h = await halt({halted: true, reason: 'incident drill'})
  assert.equal(h.status, 200)
  assert.equal((await h.json()).halted, true)
  assert.equal((await (await t.call('/api/status')).json()).halt.halted, true)
  assert.equal((await post(t.call, '/api/invoices', {amount: '0.01'})).status, 503)
  assert.equal((await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).status, 503)
  const settle = await send(t, inv, p)
  assert.equal(settle.status, 503)
  assert.equal((await settle.json()).error, 'agent_halted')
  const fac = await post(t.call, '/facilitator/settle', {paymentPayload: p, paymentRequirements: p.accepted})
  assert.equal(fac.status, 503)
  assert.equal(t.chain.submitted.length, 0, 'nothing reached the chain while halted')
  // Resume: the same signed payment now settles; both switches are in the hash-chained audit log.
  assert.equal((await halt({halted: false})).status, 200)
  assert.equal((await send(t, inv, p)).status, 200)
  const audit = await (await t.call('/api/audit')).json()
  assert.equal(audit.verification.valid, true)
  for (const type of ['agent.halted', 'payment.refused_halted', 'agent.resumed']) assert.ok(audit.entries.some(e => e.type === type), type)
  t.close()
})
