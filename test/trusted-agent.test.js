// End-to-end tests of the trusted payment agent with real ed25519 signatures and the official
// @x402/concordium facilitator rules. Only the network is replaced (see helpers.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { decodePaymentRequiredHeader, decodePaymentResponseHeader } from '@x402/core/http'
import { testApp, badgeRecord, MERCHANT, addr } from './helpers.js'
import { preflight } from '../src/guard.js'
import { auditAnchorPayload, decodeAuditAnchor, cborDecode } from '../src/anchor.js'
import { requirementsFor, sameRequirements } from '../src/x402.js'
import { evmAddress, personalSign, base58, solanaAddress } from '../src/cis8.js'
import { agentCard } from '../src/card.js'
import { toHex, fromHex } from '../src/util.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { keccak_256 } from '@noble/hashes/sha3.js'

const post = (call, path, body) => call(path, {method: 'POST', body: JSON.stringify(body)})

async function newInvoice(t, body = {amount: '0.01'}) {
  const r = await post(t.call, '/api/invoices', body)
  assert.equal(r.status, 201, JSON.stringify(await r.clone().json()))
  return (await r.json()).invoice
}

async function pay(t, inv) {
  const signed = await (await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).json()
  return t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': signed.paymentSignature}})
}

test('x402: 402 challenge, sponsored V1 transfer signed by payer and sponsor, receipt, audit and anchor', async () => {
  const t = testApp()
  const inv = await newInvoice(t)
  assert.equal(inv.payTo, MERCHANT)

  const challenge = await t.call(`/x402/invoices/${inv.id}`)
  assert.equal(challenge.status, 402)
  const required = decodePaymentRequiredHeader(challenge.headers.get('PAYMENT-REQUIRED'))
  assert.equal(required.x402Version, 2)
  assert.deepEqual(required.accepts[0].extra.feePayer, t.sponsor.address)
  assert.equal(required.accepts[0].amount, '10000')
  assert.equal(required.accepts[0].payTo, MERCHANT)

  const paid = await pay(t, inv)
  const body = await paid.json()
  assert.equal(paid.status, 200, JSON.stringify(body))
  assert.equal(body.status, 'PAID')
  assert.equal(body.receipt.payerFeeMicroCcd, '0')
  const response = decodePaymentResponseHeader(paid.headers.get('PAYMENT-RESPONSE'))
  assert.equal(response.success, true)
  assert.equal(response.payer, t.payer.address)

  // The submitted transaction is a V1 sponsored transfer: sender = payer, sponsor = facilitator.
  assert.equal(t.chain.submitted.length, 1)
  const tx = t.chain.submitted[0]
  assert.equal(tx.header.sender.toString(), t.payer.address)
  assert.equal(tx.header.sponsor?.account?.toString() ?? tx.header.sponsor?.toString(), t.sponsor.address)
  assert.ok(tx.signatures?.sender && tx.signatures?.sponsor, 'both sender and sponsor signatures present')

  await t.settle()
  const audit = await (await t.call('/api/audit')).json()
  assert.equal(audit.verification.valid, true)
  assert.deepEqual(audit.entries.map(e => e.type), ['invoice.created', 'payment.verified', 'payment.settled', 'audit.anchored'])
  assert.equal(audit.anchors[0].status, 'finalized')
  const anchorTx = audit.anchors[0].txHash
  const check = await (await t.call(`/api/audit/anchors/${anchorTx}`)).json()
  assert.equal(check.matches, true)
  assert.equal(check.anchored.seq, 3)
  t.close()
})

test('x402: a paid invoice cannot be paid twice; a replayed signature submits nothing', async () => {
  const t = testApp()
  const inv = await newInvoice(t)
  const signed = await (await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).json()
  const first = await t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': signed.paymentSignature}})
  assert.equal(first.status, 200)
  const again = await t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': signed.paymentSignature}})
  assert.equal(again.status, 200)
  assert.equal((await again.json()).receipt.txHash, (await first.json()).receipt.txHash)
  assert.equal(t.chain.submitted.length, 1)
  t.close()
})

test('x402: a payment whose accepted requirements differ from the invoice is refused before submission', async () => {
  const t = testApp()
  const a = await newInvoice(t)
  const b = await newInvoice(t, {amount: '0.02'})
  const signedForA = await (await post(t.call, '/api/demo/payer/sign', {invoiceId: a.id})).json()
  const r = await t.call(`/x402/invoices/${b.id}`, {headers: {'PAYMENT-SIGNATURE': signedForA.paymentSignature}})
  assert.equal(r.status, 402)
  assert.equal((await r.json()).error, 'requirements_mismatch')
  assert.equal(t.chain.submitted.length, 0)
  t.close()
})

test('facilitator endpoints only sponsor requirements this service issued', async () => {
  const t = testApp()
  const inv = await newInvoice(t)
  const forged = {...requirementsFor({...inv}, t.sponsor.address), payTo: addr(9)}
  const r = await post(t.call, '/facilitator/verify', {paymentPayload: {}, paymentRequirements: forged})
  assert.equal(r.status, 400)
  assert.equal((await r.json()).invalidReason, 'unknown_invoice_requirements')
  assert.equal(sameRequirements(forged, requirementsFor(inv, t.sponsor.address)), false)
  t.close()
})

test('pre-flight guard blocks before any transaction exists', async () => {
  // Wrong payTo
  let t = testApp()
  let r = await post(t.call, '/api/invoices', {amount: '0.01', payTo: addr(7)})
  assert.equal(r.status, 403)
  assert.equal((await r.json()).error, 'guard_payto_owner')
  t.close()

  // Revoked badge
  t = testApp({record: () => badgeRecord({status: 'Revoked'})})
  r = await post(t.call, '/api/invoices', {amount: '0.01'})
  assert.equal(r.status, 403)
  assert.equal((await r.json()).error, 'guard_badge_active')
  t.close()

  // Agent card bytes no longer match the on-chain hash
  t = testApp({record: () => badgeRecord({checks: {...badgeRecord().checks, card_hash_matches: false}})})
  r = await post(t.call, '/api/invoices', {amount: '0.01'})
  assert.equal((await r.json()).error, 'guard_card_hash')
  t.close()

  // High value without a Concordium ID proof
  t = testApp()
  r = await post(t.call, '/api/invoices', {amount: '150'})
  assert.equal(r.status, 403)
  assert.equal((await r.json()).error, 'guard_zk_identity')
  const audit = await (await t.call('/api/audit')).json()
  assert.deepEqual(audit.entries.map(e => e.type), ['guard.blocked'])
  assert.equal(t.chain.submitted.length, 0)
  t.close()
})

test('pre-flight guard: expired, reused and payTo-changed invoices', () => {
  const b = badgeRecord()
  const inv = {status: 'OPEN', expires: Math.floor(Date.now() / 1000) + 60, payTo: MERCHANT}
  assert.equal(preflight({badgeRecord: b, invoice: inv, payTo: MERCHANT, phase: 'settle'}).ok, true)
  const expired = preflight({badgeRecord: b, invoice: {...inv, expires: 1}, payTo: MERCHANT, phase: 'settle'})
  assert.deepEqual([expired.status, expired.code], [400, 'guard_invoice_unexpired'])
  const paid = preflight({badgeRecord: b, invoice: {...inv, status: 'PAID'}, payTo: MERCHANT, phase: 'settle'})
  assert.deepEqual([paid.status, paid.code], [409, 'guard_invoice_open'])
  const reused = preflight({badgeRecord: b, invoice: inv, payTo: MERCHANT, phase: 'settle', txHashUsed: true})
  assert.deepEqual([reused.status, reused.code], [409, 'guard_tx_unused'])
  const unlinked = preflight({badgeRecord: b, payTo: MERCHANT, phase: 'create', crossChain: {chain: 'Base (EVM)', linked: false}})
  assert.equal(unlinked.code, 'guard_cis8_link')
})

test('audit log is a SHA-256 hash chain: editing any entry breaks verification', async () => {
  const t = testApp()
  await newInvoice(t)
  await newInvoice(t, {amount: '0.02'})
  assert.equal((await t.app.audit.verify()).valid, true)
  const [first] = t.store.sql.all('SELECT * FROM audit ORDER BY seq LIMIT 1')
  const data = JSON.parse(first.data)
  data.amount = '1'
  t.store.sql.all('UPDATE audit SET data=? WHERE seq=?', JSON.stringify(data), first.seq)
  assert.equal((await t.app.audit.verify()).valid, false)
  t.close()
})

test('audit anchor payload is CBOR that round-trips', () => {
  const head = 'ab'.repeat(32), merkle = 'cd'.repeat(32)
  const bytes = auditAnchorPayload({seq: 42, head, merkle, agentId: 1776})
  assert.ok(bytes.length <= 256, 'RegisterData limit')
  const decoded = decodeAuditAnchor(toHex(bytes))
  assert.deepEqual({seq: decoded.seq, head: decoded.head, merkle: decoded.merkle, agentId: decoded.agentId}, {seq: 42, head, merkle, agentId: 1776})
  assert.equal(cborDecode(bytes).t, 'DPAUDIT')
})

test('CIS-8 proofs: EIP-191 signature recovers the settlement key; Solana address is base58 of the key', () => {
  const secret = secp256k1.utils.randomSecretKey()
  const pub = toHex(secp256k1.getPublicKey(secret, false))
  const msg = new TextEncoder().encode('canonical bytes')
  const sig = personalSign(msg, toHex(secret))
  assert.equal(sig.length, 65)
  const prefix = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${msg.length}`)
  const digest = keccak_256(new Uint8Array([...prefix, ...msg]))
  const recovered = secp256k1.Signature.fromBytes(new Uint8Array([sig[64] - 27, ...sig.slice(0, 64)]), 'recovered').recoverPublicKey(digest)
  assert.equal(toHex(recovered.toBytes(false)), pub)
  assert.match(evmAddress(pub), /^0x[0-9a-fA-F]{40}$/)
  assert.equal(base58(fromHex('00'.repeat(2) + '01')), '112')
  assert.equal(solanaAddress('00'.repeat(32)), '11111111111111111111111111111111')
})

test('agent card is served deterministically with the endpoints judges use', async () => {
  const t = testApp()
  const a = await (await t.call('/.well-known/agent-card.json')).text()
  const b = await (await t.call('/.well-known/agent-card.json')).text()
  assert.equal(a, b)
  assert.equal(a, agentCard('https://agent.test'))
  const card = JSON.parse(a)
  assert.equal(card.url, 'https://agent.test')
  assert.ok(JSON.stringify(card).includes('/mcp'))
  t.close()
})

test('remote MCP over HTTP lists tools and runs one', async () => {
  const t = testApp()
  const rpc = body => t.call('/mcp', {method: 'POST', headers: {accept: 'application/json, text/event-stream'}, body: JSON.stringify(body)})
  const list = await (await rpc({jsonrpc: '2.0', id: 1, method: 'tools/list'})).json()
  const names = list.result.tools.map(x => x.name)
  assert.ok(names.includes('verify_merchant'))
  assert.ok(names.includes('create_invoice'))
  const called = await (await rpc({jsonrpc: '2.0', id: 2, method: 'tools/call', params: {name: 'verify_merchant', arguments: {badge: 'JyP9YR7FtcBfA9LCHLQHU'}}})).json()
  assert.equal(called.result.isError ?? false, false)
  assert.match(called.result.content[0].text, /JyP9YR7FtcBfA9LCHLQHU/)
  t.close()
})

// ---- Protocol-Level Tokens -------------------------------------------------------------------
import { createPaymentPayload, headers as x402headers } from '../src/x402.js'

async function payPlt(t, inv, {decimals = 6} = {}) {
  const challenge = await t.call(`/x402/invoices/${inv.id}`)
  assert.equal(challenge.status, 402)
  const requirements = decodePaymentRequiredHeader(challenge.headers.get('PAYMENT-REQUIRED')).accepts[0]
  const payload = await createPaymentPayload(requirements, {chain: t.chain, sender: t.payer.address, signer: t.payer.signer,
    resource: {url: `https://agent.test/x402/invoices/${inv.id}`}, tokenDecimals: async () => decimals})
  return t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': x402headers.encodePaymentSignatureHeader(payload)}})
}

test('PLT: a sponsored tokenUpdate pays a token invoice; the node TokenTransfer event is cross-checked', async () => {
  const t = testApp({payerTokens: {TUSD: {units: 5_000_000n, decimals: 6}}})
  const inv = await newInvoice(t, {amount: '1250000', asset: 'TUSD'})
  assert.equal(inv.asset, 'TUSD')
  assert.equal(inv.decimals, 6)
  assert.equal(inv.amountDisplay, '1.25 TUSD (1250000 units)')
  const paid = await payPlt(t, inv)
  const body = await paid.json()
  assert.equal(paid.status, 200, JSON.stringify(body))
  assert.equal(body.receipt.asset, 'TUSD')
  assert.equal(body.receipt.payerFeeMicroCcd, '0')
  const tx = t.chain.submitted[0]
  assert.ok(tx.payload.operations, 'token update, not a CCD transfer')
  assert.equal(tx.header.sender.toString(), t.payer.address)
  assert.ok(tx.signatures?.sponsor, 'sponsor signed')
  t.close()
})

test('PLT: the facilitator refuses a payer without enough tokens before anything is submitted', async () => {
  const t = testApp({payerTokens: {TUSD: {units: 10n, decimals: 6}}})
  const inv = await newInvoice(t, {amount: '1250000', asset: 'TUSD'})
  const r = await payPlt(t, inv)
  assert.equal(r.status, 402)
  assert.match((await r.json()).error, /insufficient_token_funds/)
  assert.equal(t.chain.submitted.length, 0)
  t.close()
})

test('PLT: a payload built with the wrong token decimals is refused', async () => {
  const t = testApp({payerTokens: {TUSD: {units: 5_000_000n, decimals: 6}}})
  const inv = await newInvoice(t, {amount: '1250000', asset: 'TUSD'})
  const r = await payPlt(t, inv, {decimals: 2})
  assert.equal(r.status, 402)
  assert.match((await r.json()).error, /decimals/)
  assert.equal(t.chain.submitted.length, 0)
  t.close()
})

test('PLT: a paused token cannot be invoiced', async () => {
  const t = testApp({plt: (await import('./helpers.js')).fakePlt({TUSD: {decimals: 6, paused: true}})})
  const r = await post(t.call, '/api/invoices', {amount: '100', asset: 'TUSD'})
  assert.equal(r.status, 400)
  assert.equal((await r.json()).error, 'token_paused')
  t.close()
})

test('demo holder: the admin upload needs the bearer token and an identity input; no input means 503', async () => {
  const t = testApp()
  const put = (auth, body) => t.call('/api/admin/zk-demo-holder', {method: 'PUT', headers: auth ? {authorization: auth} : {}, body: JSON.stringify(body)})
  assert.equal((await put(null, {type: 'identity'})).status, 401, 'no admin token configured: closed')
  t.close()
  const { createApp } = await import('../src/app.js')
  const { DatabaseSync } = await import('node:sqlite')
  const { createStore, sqliteAdapter } = await import('../src/store.js')
  const db = new DatabaseSync(':memory:')
  const app = createApp({store: createStore(sqliteAdapter(db)), chain: {}, publicUrl: 'https://agent.test', adminToken: 'secret-token', zk: {demoPresentation: async () => ({})}})
  const call = (path, init) => app.fetch(new Request('https://agent.test' + path, {...init, headers: {'content-type': 'application/json', ...(init.headers ?? {})}}))
  assert.equal((await call('/api/admin/zk-demo-holder', {method: 'PUT', headers: {authorization: 'Bearer wrong-token!'}, body: '{}'})).status, 401)
  assert.equal((await call('/api/admin/zk-demo-holder', {method: 'PUT', headers: {authorization: 'Bearer secret-token'}, body: '{"type":"account"}'})).status, 400)
  const none = await call('/api/zk/demo-holder', {method: 'POST', body: '{"sessionId":"00"}'})
  assert.equal(none.status, 503)
  assert.equal((await none.json()).error, 'demo_holder_unavailable')
  db.close()
})

test('the deployed agent card still hashes to what badge #1776 anchors on chain', async () => {
  const { ANCHORED_CARD } = await import('../src/config.js')
  const bytes = new TextEncoder().encode(agentCard(ANCHORED_CARD.publicUrl))
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex')
  assert.equal(hash, ANCHORED_CARD.sha256, 'card.js changed: re-anchor with setAgentURI before deploying')
})

test('judge pages: /deck has eight slides with explorer links; MCP payment requirements carry the resource URL', async () => {
  const t = testApp()
  const deck = await t.call('/deck')
  assert.equal(deck.status, 200)
  const html = await deck.text()
  assert.equal((html.match(/<section class="slide"/g) ?? []).length, 8)
  for (const m of html.matchAll(/ccdexplorer\.io\/testnet\/transaction\/([0-9a-f]+)/g)) assert.equal(m[1].length, 64)
  const inv = await newInvoice(t)
  const r = await t.app.api.x402(inv.id, null, '')
  assert.equal((await r.json()).resource.url, `https://agent.test/x402/invoices/${inv.id}`)
  t.close()
})
