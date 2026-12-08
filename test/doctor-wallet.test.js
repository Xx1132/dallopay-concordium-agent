// x402 Doctor compatibility (standing x402 resource, Bazaar declaration, seller proof, the cached live check and its
// badge) and the judge's own-wallet flows (paying over x402 with a transaction hash, pinning a card hash in CIS-8004).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { decodePaymentRequiredHeader, decodePaymentResponseHeader, encodePaymentSignatureHeader } from '@x402/core/http'
import { testApp, addr, MERCHANT } from './helpers.js'
import { SELLER_PROOF } from '../src/seller-proof.js'
import { judgeCard, agentCard } from '../src/card.js'
import { ANCHORED_CARD, DALLOPAY, TESTNET } from '../src/config.js'
import { badgeOf } from '../src/registry.js'
import { sha256Hex, toHex } from '../src/util.js'

const post = (call, path, body = {}) => call(path, {method: 'POST', body: JSON.stringify(body)})
const JUDGE = addr(77)
const hash = n => n.toString(16).padStart(64, '0')

test('standing x402 resource: GET /x402/pay always answers 402 with its own URL; the invoice is reused until paid; a payment there settles it', async () => {
  const t = testApp()
  const a = await t.call('/x402/pay')
  assert.equal(a.status, 402)
  const required = decodePaymentRequiredHeader(a.headers.get('PAYMENT-REQUIRED'))
  assert.equal(required.resource.url, 'https://agent.test/x402/pay', 'resource.url is the URL that was asked for')
  assert.deepEqual([required.accepts[0].amount, required.accepts[0].payTo, required.accepts[0].network], ['10000', MERCHANT, TESTNET.caip2])
  const b = decodePaymentRequiredHeader((await t.call('/x402/pay')).headers.get('PAYMENT-REQUIRED'))
  assert.equal(b.accepts[0].extra.invoiceId, required.accepts[0].extra.invoiceId, 'the same standing invoice')
  // Pay it at /x402/pay with the demo payer's signature.
  const id = required.accepts[0].extra.invoiceId
  const signed = await (await post(t.call, '/api/demo/payer/sign', {invoiceId: id})).json()
  const paid = await t.call('/x402/pay', {headers: {'PAYMENT-SIGNATURE': signed.paymentSignature}})
  assert.equal(paid.status, 200)
  assert.equal(decodePaymentResponseHeader(paid.headers.get('PAYMENT-RESPONSE')).success, true)
  const next = decodePaymentRequiredHeader((await t.call('/x402/pay')).headers.get('PAYMENT-REQUIRED'))
  assert.notEqual(next.accepts[0].extra.invoiceId, id, 'a paid standing invoice is replaced')
  assert.equal((await t.call('/x402/pay', {headers: {'PAYMENT-SIGNATURE': encodePaymentSignatureHeader({x402Version: 2, payload: {}})}})).status, 400)
  t.close()
})

test('every 402 carries a valid Bazaar discovery declaration (the shape @x402/extensions/bazaar builds)', async () => {
  const t = testApp()
  const inv = (await (await post(t.call, '/api/invoices', {amount: '0.01'})).json()).invoice
  for (const [path, template] of [[`/x402/invoices/${inv.id}`, '/x402/invoices/:id'], ['/x402/pay', null]]) {
    const r = decodePaymentRequiredHeader((await t.call(path)).headers.get('PAYMENT-REQUIRED'))
    const bz = r.extensions.bazaar
    assert.equal(bz.routeTemplate ?? null, template, path)
    assert.deepEqual([bz.info.input.type, bz.info.input.method, bz.info.output.type], ['http', 'GET', 'json'])
    if (template) assert.equal(bz.info.input.pathParams.id, inv.id)
    // A small JSON-Schema check of info against schema (types, required, enum, const, pattern, additionalProperties).
    const check = (schema, value, at = '') => {
      if (schema.const !== undefined) assert.equal(value, schema.const, at)
      if (schema.enum) assert.ok(schema.enum.includes(value), at)
      if (schema.pattern) assert.match(value, new RegExp(schema.pattern), at)
      if (schema.type === 'object') {
        assert.equal(typeof value, 'object', at)
        for (const k of schema.required ?? []) assert.ok(k in value, `${at}.${k} required`)
        if (schema.additionalProperties === false) for (const k of Object.keys(value)) assert.ok(k in (schema.properties ?? {}), `${at}.${k} not declared`)
        for (const [k, sub] of Object.entries(schema.properties ?? {})) if (k in value) check(sub, value[k], `${at}.${k}`)
      }
      if (schema.type === 'string') assert.equal(typeof value, 'string', at)
    }
    check(bz.schema, bz.info)
    assert.ok(!JSON.stringify(bz.schema).includes('"$ref"'), 'no external references')
  }
  t.close()
})

test('seller proof: /.well-known/concordium-proof.json is the x402 Doctor format, bound to this origin, network and payTo', async () => {
  const t = testApp()
  const res = await t.call('/.well-known/concordium-proof.json')
  assert.equal(res.status, 200)
  const p = await res.json()
  assert.deepEqual(p, SELLER_PROOF)
  assert.deepEqual([p.type, p.version, p.network, p.payTo, p.origin], ['concordium-x402-seller-proof', 1, 'testnet', DALLOPAY.merchantAccount, ANCHORED_CARD.publicUrl])
  const challenge = createHash('sha256').update(`concordium-x402-seller-proof:v1|testnet|${p.origin}|${p.payTo}`).digest('hex')
  assert.equal(p.challenge, challenge)
  assert.equal(p.presentation.presentationContext.toLowerCase(), challenge)
  const creds = p.presentation.verifiableCredential
  assert.equal(creds.length, 1)
  assert.match(creds[0].credentialSubject.id, /^did:ccd:testnet:cred:[0-9a-f]{96}$/)
  // The statements are the ones x402 Doctor turns into facts; no attribute value is revealed.
  const st = creds[0].credentialSubject.statement
  assert.deepEqual(st.map(s => s.attributeTag), ['dob', 'idDocExpiresAt', 'nationality', 'countryOfResidence'])
  assert.ok(st.every(s => ['AttributeInRange', 'AttributeNotInSet'].includes(s.type)))
  assert.ok(!JSON.stringify(p).includes('"attributes"') && !JSON.stringify(p).includes('revealAttribute'))
  t.close()
})

test('x402 Doctor live check: asked at most once per period, kept as received, shown as a badge; failures fall back to the last answer', async () => {
  const calls = []
  let answer = {url: 'https://agent.test/x402/pay', badge: {verdict: 'verified', summary: 'Verified by Concordium', agent: {tokenId: '1776'}, payees: [{outcome: 'verified-wallet'}]}, proof: {status: 'verified', facts: ['adult', 'id-document-valid', 'outside-embargo']}}
  const doctorFetch = async (url, init) => { calls.push({url, body: JSON.parse(init.body)}); if (answer === 'down') throw Error('connect ECONNREFUSED'); return new Response(JSON.stringify(answer), {status: 200}) }
  const t = testApp({extra: {doctorFetch, doctorTtlMs: 60000}})
  const a = await (await t.call('/api/x402-doctor')).json()
  assert.deepEqual([a.verdict, a.proof, a.facts.length, a.cached], ['verified', 'verified', 3, false])
  assert.deepEqual(calls[0], {url: 'https://x402-doctor.fizzl.eu/api/v1/concordium/seller', body: {url: 'https://agent.test/x402/pay'}})
  assert.match(a.reproduce, /^curl -s -X POST https:\/\/x402-doctor\.fizzl\.eu\/api\/v1\/concordium\/seller/)
  assert.equal((await (await t.call('/api/x402-doctor')).json()).cached, true)
  assert.equal(calls.length, 1, 'cached within the period')
  const svg = await (await t.call('/badge/x402-doctor.svg')).text()
  assert.match(svg, /^<svg[^>]+aria-label="x402 Doctor: verified · ZK proof verified"/)
  assert.equal(calls.length, 1)
  // A refresh within a minute does not call again; an outage keeps the last answer.
  assert.equal((await (await t.call('/api/x402-doctor?refresh=1')).json()).cached, true)
  t.store.sql.all("UPDATE settings SET v=json_set(v,'$.checkedAt','2020-01-01T00:00:00.000Z') WHERE k='doctor_check'")
  answer = 'down'
  const kept = await (await t.call('/api/x402-doctor')).json()
  assert.deepEqual([kept.verdict, kept.cached, /ECONNREFUSED/.test(kept.lastError)], ['verified', true, true])
  // A seller the checker calls a problem is shown as such, not as verified.
  answer = {url: 'x', badge: {verdict: 'problem', summary: 'payTo mismatch'}, proof: null}
  t.store.sql.all("UPDATE settings SET v=json_set(v,'$.checkedAt','2020-01-01T00:00:00.000Z') WHERE k='doctor_check'")
  const bad = await (await t.call('/api/x402-doctor')).json()
  assert.equal(bad.verdict, 'problem')
  assert.match(await (await t.call('/badge/x402-doctor.svg')).text(), /aria-label="x402 Doctor: problem"/)
  const audit = await (await t.call('/api/audit')).json()
  assert.ok(audit.entries.some(e => e.type === 'doctor.checked' && e.data.verdict === 'verified'))
  t.close()
})

test('own wallet, x402: a transfer the judge signs is presented by hash at the x402 URL and settles the invoice once', async () => {
  const t = testApp()
  const inv = (await (await post(t.call, '/api/invoices', {amount: '0.1'})).json()).invoice
  const status = t.chain.status
  t.chain.status = async h => h === hash(7) ? {status: 'finalized', outcome: 'success', sender: JUDGE, to: MERCHANT, amount: '100000', memo: inv.direct.memoHex, cost: '1300', blockHashes: ['ab'.repeat(32)]} : status(h)
  const required = decodePaymentRequiredHeader((await t.call(`/x402/invoices/${inv.id}`)).headers.get('PAYMENT-REQUIRED'))
  // What the page sends: the 402's own requirements, and the wallet's transaction hash.
  const header = Buffer.from(JSON.stringify({x402Version: 2, resource: required.resource, accepted: required.accepts[0], payload: {transactionHash: hash(7), payer: JUDGE}})).toString('base64')
  const r = await t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': header}})
  const body = await r.json()
  assert.equal(r.status, 200, JSON.stringify(body))
  assert.deepEqual([body.receipt.payer, body.receipt.txHash, body.method], [JUDGE, hash(7), 'x402-transaction-proof'])
  assert.equal(t.chain.submitted.length, 0, 'the judge’s wallet sent it; the agent signed nothing')
  t.close()
})

test('own wallet, CIS-8004: the pin plan registers a test agent with the served card’s hash, never touches other agents, and the result is checked by x402-guard', async () => {
  const cardUrl = `https://agent.test/agents/judge/${JUDGE}/agent-card.json`
  const card = judgeCard('https://agent.test', JUDGE)
  const sha = await sha256Hex(new TextEncoder().encode(card))
  let agents = [{token_id: 41, owner_account: JUDGE, agent_uri: 'https://their-real-agent.example/card.json', status: 'Active', last_event_block: 1}]
  const interopFetch = async (url, init) => {
    const u = String(url)
    if (u.startsWith(TESTNET.indexer)) return new Response(JSON.stringify({agents}))
    if (u.includes('agent-registry-mcp')) {
      const id = JSON.parse(init.body).params.arguments.token_id
      const a = agents.find(x => Number(x.token_id) === id)
      return new Response(JSON.stringify({result: {content: [{type: 'text', text: JSON.stringify({network: 'testnet', token_address: badgeOf(id), token_id_u64: id, owner_account: JUDGE, agent_wallet: null, agent_uri: a.agent_uri, metadata_hash_hex: sha, status: 'Active'})}]}}))
    }
    if (u === cardUrl) return new Response(card)
    return new Response('nf', {status: 404})
  }
  const t = testApp({extra: {interopFetch}})
  const served = await t.call(`/agents/judge/${JUDGE}/agent-card.json`)
  assert.equal(await served.text(), card)
  assert.equal(JSON.parse(card).name, 'Test agent pinned from the DalloPay live demo')
  assert.equal((await t.call('/agents/judge/notanaccount/agent-card.json')).status, 404)

  const plan = await (await t.call(`/api/wallet/pin-plan?account=${JUDGE}`)).json()
  assert.deepEqual([plan.action, plan.entrypoint, plan.cardUrl, plan.sha256, plan.contract.index, plan.tokenId], ['register', 'CIS-8004.register', cardUrl, sha, 12802, null])
  assert.deepEqual(plan.parameters, {agent_uri: {Some: [cardUrl]}, metadata_hash: {Some: [[...Buffer.from(sha, 'hex')]]}, external_reference: {None: []}, initial_metadata: []})
  assert.equal((await t.call('/api/wallet/pin-plan?account=nope')).status, 400)

  // Before finality, from another sender, and rejected transactions are not a pin.
  const statuses = {[hash(1)]: {status: 'committed'}, [hash(2)]: {status: 'finalized', outcome: 'success', sender: addr(9)}, [hash(3)]: {status: 'finalized', outcome: 'reject', sender: JUDGE}, [hash(4)]: {status: 'finalized', outcome: 'success', sender: JUDGE}}
  t.chain.status = async h => statuses[h] ?? {status: 'absent'}
  const result = async h => (await t.call(`/api/wallet/pin-result?account=${JUDGE}&tx=${h}`)).json()
  assert.equal((await result(hash(1))).state, 'waiting')
  assert.equal((await result(hash(2))).state, 'refused')
  assert.equal((await result(hash(3))).state, 'refused')
  assert.equal((await result(hash(4))).state, 'indexing', 'finalized, not yet listed by the indexer')
  agents = [...agents, {token_id: 42, owner_account: JUDGE, agent_uri: cardUrl, status: 'Active', last_event_block: 2}]
  const pinned = await result(hash(4))
  assert.deepEqual([pinned.state, pinned.agentId, pinned.verdict], ['pinned', 42, 'PASS'])
  assert.ok(pinned.checks.find(c => c.id === 'card_hash_on_chain').pass)
  assert.equal((await result(hash(4))).audit, pinned.audit, 'recorded once')
  // Next time the same account re-pins its test agent with setAgentURI, and still not agent #41.
  const again = await (await t.call(`/api/wallet/pin-plan?account=${JUDGE}`)).json()
  assert.deepEqual([again.action, again.tokenId, again.parameters.token_id], ['setAgentURI', 42, '2a00000000000000'])
  t.close()
})

test('the anchored agent card is unchanged by this round (badge #1776 still pins these bytes)', async () => {
  assert.equal(await sha256Hex(new TextEncoder().encode(agentCard(ANCHORED_CARD.publicUrl))), ANCHORED_CARD.sha256)
  assert.equal(toHex(new Uint8Array(0)), '')
})
