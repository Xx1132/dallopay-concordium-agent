// Agent-to-agent badge checks in both directions: the seller verifies the buyer's CIS-8004 badge
// before settlement, and the buyer verifies the seller's badge before it signs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { testApp, badgeRecord, account } from './helpers.js'
import { checkMandate, DEFAULT_MANDATE } from '../src/mandate.js'
import { TESTNET } from '../src/config.js'

const post = (call, path, body) => call(path, {method: 'POST', body: JSON.stringify(body)})
const PAYER = account(2).address
const BUYER_BADGE = 'buyer-badge-2001'
const withBuyerBadge = {
  owners: {[PAYER]: [{tokenId: 2001, status: 'Active', badge: BUYER_BADGE}]},
  record: badge => badge === BUYER_BADGE ? badgeRecord({badge, tokenId: 2001, owner: PAYER, agentWallet: PAYER}) : badgeRecord()
}
async function payInvoice(t, body) {
  const c = await post(t.call, '/api/invoices', body)
  assert.equal(c.status, 201)
  const inv = (await c.json()).invoice
  const signed = await (await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).json()
  return {inv, res: await t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': signed.paymentSignature}})}
}

test('two-way: a buyer with a verified badge is named in the receipt', async () => {
  const t = testApp(withBuyerBadge)
  const {inv, res} = await payInvoice(t, {amount: '0.01', requireBuyerBadge: true})
  assert.equal(inv.buyerBadgeRequired, true)
  const body = await res.json()
  assert.equal(res.status, 200, JSON.stringify(body))
  assert.equal(body.receipt.buyerAgent.verified, true)
  assert.equal(body.receipt.buyerAgent.tokenId, 2001)
  t.close()
})

test('two-way: an invoice that requires a buyer badge refuses a payer without one, before anything is submitted', async () => {
  const t = testApp()
  const {res} = await payInvoice(t, {amount: '0.01', requireBuyerBadge: true})
  const body = await res.json()
  assert.equal(res.status, 403)
  assert.equal(body.error, 'guard_buyer_badge')
  assert.equal(t.chain.submitted.length, 0)
  // Without the requirement the same payer pays, and the receipt says no badge was found.
  const ok = await payInvoice(t, {amount: '0.01'})
  const receipt = (await ok.res.json()).receipt
  assert.equal(ok.res.status, 200)
  assert.equal(receipt.buyerAgent.verified, false)
  t.close()
})

test('two-way: the buyer refuses a seller without a verified badge when its mandate requires one', () => {
  const req = {scheme: 'exact', network: TESTNET.caip2, amount: '10000', asset: 'CCD', payTo: account(7).address, maxTimeoutSeconds: 300, extra: {feePayer: account(7).address}}
  const strict = {...DEFAULT_MANDATE, requireSellerBadge: true}
  assert.equal(checkMandate(req, {sender: PAYER, mandate: strict, seller: {verified: false, reason: 'no Active CIS-8004 badge owned by this account'}}).code, 'mandate_seller_badge')
  assert.equal(checkMandate(req, {sender: PAYER, mandate: strict, seller: {verified: true, tokenId: 1776, badge: 'b'}}).ok, true)
  assert.equal(checkMandate(req, {sender: PAYER, seller: {verified: false}}).ok, true, 'reported but not required by default')
})

test('the deployed buyer card still hashes to what badge #1981 anchors on chain (setAgentURI a5ccc2f1)', async () => {
  const { buyerCard } = await import('../src/card.js')
  const { createHash } = await import('node:crypto')
  const sha = createHash('sha256').update(buyerCard('https://dallopay-concordium-agent.nanna5934.workers.dev')).digest('hex')
  assert.equal(sha, 'b4fd96899095dab27bdc40535cee26ef9e944883b7bafa8dd1cf196377bdcc5a', 'card bytes changed: re-anchor badge #1981 first')
})

test('the second buyer card (agent #2008, separate identity) still hashes to what its badge anchors on chain (setAgentURI 2ef46b5d)', async () => {
  const { buyerCard2 } = await import('../src/card.js')
  const { createHash } = await import('node:crypto')
  const { ANCHORED_CARD, BUYER_2 } = await import('../src/config.js')
  assert.equal(createHash('sha256').update(buyerCard2(ANCHORED_CARD.publicUrl)).digest('hex'), 'ee8b6e8f1c3a7ec229d3e357cd50f03deb2efcb34beabb378549f76d5eda5400')
  assert.equal(BUYER_2.agentId, 2008)
})

test('the kill-switch canary card still hashes to what agent #2012 anchored on chain (register aea312a1)', async () => {
  const { canaryCard } = await import('../src/card.js')
  const { ANCHORED_CARD } = await import('../src/config.js')
  const { createHash } = await import('node:crypto')
  assert.equal(createHash('sha256').update(canaryCard(ANCHORED_CARD.publicUrl)).digest('hex'), 'fd818c6e0f8f3fad3c175c35ac4abd32ed789d71070f6fdf3f002e67d0b6ac1c', 'card bytes changed: a canary registered with this card no longer verifies')
})
