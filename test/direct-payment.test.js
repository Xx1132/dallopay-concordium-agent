// Payment from any Concordium wallet: a CCD transfer with the invoice id as memo. The chain reads are
// replaced by what the wallet-proxy returns for such a transfer.
import test from 'node:test'
import assert from 'node:assert/strict'
import { testApp, addr, MERCHANT } from './helpers.js'
import { toHex } from '../src/util.js'

const post = (call, path, body = {}) => call(path, {method: 'POST', body: JSON.stringify(body)})
const OUTSIDER = addr(42)
const hash = n => n.toString(16).padStart(64, '0')
const cbor = id => '7827' + toHex(new TextEncoder().encode(id))

function withChainTransfers(t, transfers) {
  t.chain.accountTransactions = async address => ({transactions: transfers.filter(x => x.to === address).map(x => ({transactionHash: x.hash,
    details: {type: 'transferWithMemo', transferDestination: x.to, transferSource: x.from, memo: x.memo, transferAmount: x.amount}}))})
  const status = t.chain.status
  t.chain.status = async h => {
    const x = transfers.find(y => y.hash === h)
    return x ? {status: 'finalized', outcome: 'success', sender: x.from, to: x.to, amount: x.amount, memo: x.memo, cost: '5383703', blockHashes: ['ab'.repeat(32)]} : status(h)
  }
}
async function invoice(t, body = {amount: '0.01'}) {
  const r = await post(t.call, '/api/invoices', body)
  assert.equal(r.status, 201)
  return (await r.json()).invoice
}

test('direct: the invoice tells any wallet what to send; the payment is found on chain and settles the invoice', async () => {
  const t = testApp()
  const inv = await invoice(t)
  assert.deepEqual(inv.direct, {payTo: MERCHANT, amountCcd: '0.01', memoText: inv.id, memoHex: cbor(inv.id)})
  const transfers = []
  withChainTransfers(t, transfers)
  const waiting = await (await post(t.call, `/api/invoices/${inv.id}/direct`)).json()
  assert.equal(waiting.status, 'WAITING')
  transfers.push({hash: hash(1), from: OUTSIDER, to: MERCHANT, amount: '10000', memo: cbor(inv.id)})
  const paid = await post(t.call, `/api/invoices/${inv.id}/direct`)
  const body = await paid.json()
  assert.equal(paid.status, 200, JSON.stringify(body))
  assert.equal(body.status, 'PAID')
  assert.equal(body.receipt.payer, OUTSIDER)
  assert.equal(body.receipt.txHash, hash(1))
  assert.equal(t.chain.submitted.length, 0, 'DalloPay signed nothing; the payer did')
  await t.settle()
  const audit = await (await t.call('/api/audit')).json()
  assert.ok(audit.entries.some(e => e.type === 'payment.settled' && e.data?.method === 'direct-transfer-with-memo' || JSON.stringify(e).includes('direct-transfer-with-memo')))
  assert.equal(audit.verification.valid, true)
  t.close()
})

test('direct: wrong amount, wrong memo, payee paying itself and a reused transaction are refused; the invoice stays open', async () => {
  const t = testApp()
  const a = await invoice(t), b = await invoice(t)
  const transfers = [
    {hash: hash(2), from: OUTSIDER, to: MERCHANT, amount: '9999', memo: cbor(a.id)},
    {hash: hash(3), from: OUTSIDER, to: MERCHANT, amount: '10000', memo: cbor(b.id)},
    {hash: hash(4), from: MERCHANT, to: MERCHANT, amount: '10000', memo: cbor(a.id)},
    {hash: hash(5), from: OUTSIDER, to: MERCHANT, amount: '10000', memo: toHex(new TextEncoder().encode(a.id))}
  ]
  withChainTransfers(t, transfers)
  for (const [h, failed] of [[hash(2), 'amount_exact'], [hash(3), 'memo_is_invoice'], [hash(4), 'payer_is_not_payee']]) {
    const r = await post(t.call, `/api/invoices/${a.id}/direct`, {txHash: h})
    const body = await r.json()
    assert.equal(r.status, 409, h)
    assert.equal(body.error, 'direct_payment_mismatch')
    assert.ok(body.checks.find(c => c.id === failed && !c.pass), failed)
  }
  assert.equal((await (await t.call(`/api/invoices/${a.id}`)).json()).status, 'OPEN')
  // A raw UTF-8 memo is accepted too; then the same transaction cannot pay the twin invoice.
  assert.equal((await post(t.call, `/api/invoices/${a.id}/direct`, {txHash: hash(5)})).status, 200)
  const again = await post(t.call, `/api/invoices/${b.id}/direct`, {txHash: hash(5)})
  assert.equal(again.status, 409)
  assert.equal((await again.json()).error, 'tx_already_used')
  t.close()
})

test('direct: PLT invoices are paid over x402 only', async () => {
  const t = testApp({payerTokens: {TUSD: {units: 5_000_000n, decimals: 6}}})
  const inv = await invoice(t, {amount: '1000', asset: 'TUSD'})
  assert.equal(inv.direct, null)
  const r = await post(t.call, `/api/invoices/${inv.id}/direct`)
  assert.equal(r.status, 400)
  t.close()
})
