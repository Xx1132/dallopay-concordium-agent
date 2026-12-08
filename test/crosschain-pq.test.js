// Post-quantum attestations, cross-chain identity-gated settlement and the ecosystem seller guard.
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519.js'
import { testApp, badgeRecord, account } from './helpers.js'
import { deriveAttestationKeys, signStatement, verifyAttestation, statementBytes } from '../src/attest.js'
import { generateSettlementKeys, solanaAddress, evmAddress, base58 } from '../src/cis8.js'
import { base58decode, signTransfer } from '../src/solana.js'
import { decodeSignedTx, signEip1559 } from '../src/evm.js'
import { AA, encode, tokenAddress, userOpHash, signUserOp } from '../src/aa.js'
import { settlementQuote } from '../src/quote.js'
import { guardSeller } from '../src/interop.js'
import { TESTNET, BASE_SETTLEMENT } from '../src/config.js'
import { readFileSync } from 'node:fs'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { canonicalJson, toHex, sha256Hex } from '../src/util.js'

const SEED = '42'.repeat(32)
const post = (call, path, body) => call(path, {method: 'POST', body: JSON.stringify(body)})
const PAYER = account(2).address
const BUYER_BADGE = 'buyer-badge-1981'
const settlementKeys = generateSettlementKeys()
const pub = {base: settlementKeys.base.publicKeyHex, solana: settlementKeys.solana.publicKeyHex}

function shortVec(bytes, at) { let n = 0, shift = 0, i = at; for (;;) { const b = bytes[i++]; n |= (b & 0x7f) << shift; if (!(b & 0x80)) return [n, i]; shift += 7 } }
/** A Solana devnet stand-in: it checks the transaction signature like a validator and reads back what was sent. */
function fakeSolana({funded = true} = {}) {
  const sent = new Map()
  return {
    sent,
    call: async method => method === 'getMinimumBalanceForRentExemption' ? 890880 : null,
    balance: async a => a === solanaAddress(pub.solana) ? 0n : (funded ? 5_000_000_000n : 0n),
    blockhash: async () => base58(new Uint8Array(32).fill(9)),
    async send(tx) {
      if (!funded) throw Error('Solana sendTransaction: Transaction simulation failed: Attempt to debit an account but found no record of a prior credit.')
      const sig = tx.slice(1, 65), msg = tx.slice(65)
      const [nKeys, at] = shortVec(msg, 3)
      const keys = Array.from({length: nKeys}, (_, i) => msg.slice(at + i * 32, at + i * 32 + 32))
      assert.ok(ed25519.verify(sig, msg, keys[0]), 'treasury signature verifies')
      let p = at + nKeys * 32 + 32 + 1
      p += 1; const [na, p1] = shortVec(msg, p); p = p1 + na; const [nd, p2] = shortVec(msg, p); const data = msg.slice(p2, p2 + nd); p = p2 + nd
      const lamports = data.slice(4, 12).reduceRight((n, b) => n * 256n + BigInt(b), 0n)
      p += 1; const [nm, p3] = shortVec(msg, p); p = p3 + nm; const [ml, p4] = shortVec(msg, p)
      const signature = base58(sig)
      sent.set(signature, {success: true, from: base58(keys[0]), to: base58(keys[1]), lamports: lamports.toString(), memo: new TextDecoder().decode(msg.slice(p4, p4 + ml))})
      return signature
    },
    waitFinalized: async () => ({status: 'finalized', slot: 1}),
    readTransfer: async s => sent.get(s) ?? null
  }
}
const fakeEvm = () => ({balance: async () => 0n, nonce: async () => 0n, fees: async () => ({maxPriorityFeePerGas: 1n, maxFeePerGas: 2n}), readTransfer: async () => null})
/** A Base Sepolia stand-in for the sponsored user operation: it decodes execute(token, 0, settle(merchant, amount, memo)) and enforces one settlement per memo like the contract. */
function fakeAa({fail = false} = {}) {
  const sent = [], used = new Set(), byTx = new Map()
  return {
    sent,
    async send({callData, sender}) {
      if (fail) throw Error('eth_paymasterAndDataForUserOperation (paymaster.base.org): no paymaster found')
      const h = callData.slice(2)
      assert.equal(h.slice(0, 8), encode.execute('0x' + '00'.repeat(20), 0n, '0x').slice(2, 10))
      const token = '0x' + h.slice(8 + 24, 8 + 64), inner = h.slice(8 + 64 * 4)
      const merchant = '0x' + inner.slice(8 + 24, 8 + 64), amount = BigInt('0x' + inner.slice(8 + 64, 8 + 128)).toString()
      const len = parseInt(inner.slice(8 + 192, 8 + 256), 16), memo = Buffer.from(inner.slice(8 + 256, 8 + 256 + len * 2), 'hex').toString()
      if (used.has(memo)) return {userOpHash: '0x' + 'ee'.repeat(32), success: false, txHash: '0x' + 'ef'.repeat(32), block: 2}
      used.add(memo)
      const txHash = '0x' + crypto.randomBytes(32).toString('hex')
      byTx.set(txHash, {success: true, block: 1, event: true, merchant, amount, memo, token, sender})
      sent.push({token, merchant, amount, memo, sender})
      return {userOpHash: '0x' + 'ab'.repeat(32), success: true, txHash, block: 1, paymaster: '0xf5d253b62543c6ef526309d497f619cef95ad430', bundler: 'test'}
    },
    readSettlement: async tx => byTx.get(tx) ?? null,
    isSettled: async (token, memo) => used.has(memo)
  }
}
const fakeQuote = async inv => ({at: '2026-12-08T00:00:00.000Z', invoiceAsset: inv.asset, invoiceAmount: inv.amount, usdValue: '0.0001', microUsd: '100', lamports: '1667', rates: {}, assumptions: []})
const fakeCatalog = async ids => ({catalog: 'https://dallopay.com/api/v1/assets?operation=transfer', apiVersion: '1', assets: Object.fromEntries(ids.map(id => [id, {assetId: id}]))})

function settlementApp({funded = true, withBadge = true} = {}) {
  const solana = fakeSolana({funded}), aa = fakeAa()
  const t = testApp({
    owners: withBadge ? {[PAYER]: [{tokenId: 1981, status: 'Active', badge: BUYER_BADGE}]} : {},
    record: badge => badge === BUYER_BADGE ? badgeRecord({badge, tokenId: 1981, owner: PAYER, agentWallet: PAYER}) : badgeRecord(),
    extra: {attestationSeed: SEED, settlementKeys: pub, solana, evm: fakeEvm(), aa, quote: fakeQuote, catalog: fakeCatalog}
  })
  return {...t, solana, aa}
}
function verifiedZk(store) {
  const id = crypto.randomBytes(16).toString('hex')
  store.sql.all('INSERT INTO zk_sessions(id,purpose,request,request_anchor_tx,created,expires,status,result,audit_anchor_tx) VALUES (?,?,?,?,?,?,?,?,?)',
    id, 'merchant-settlement', '{}', 'aa'.repeat(32), 1, 9999999999, 'VERIFIED', 'ee'.repeat(32), 'bb'.repeat(32))
  return id
}
async function paidInvoice(t, body) {
  const inv = (await (await post(t.call, '/api/invoices', body)).json()).invoice
  const signed = await (await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).json()
  const res = await t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': signed.paymentSignature}})
  assert.equal(res.status, 200)
  return inv
}

test('attestation: ML-DSA-65 + Ed25519 sign a statement; OpenSSL verifies it; a changed statement or another key fails', () => {
  const keys = deriveAttestationKeys(SEED)
  assert.equal(keys.pq.publicKey.length, 1952)
  const att = signStatement(keys, {type: 'x', amount: '10000'})
  const pk = {mldsa65PublicKey: keys.pq.publicKey, ed25519PublicKey: keys.ed.publicKey}
  assert.deepEqual(verifyAttestation(att, pk), {mldsa65: true, ed25519: true, verified: true})
  assert.equal(verifyAttestation({...att, statement: {type: 'x', amount: '10001'}}, pk).verified, false)
  const other = deriveAttestationKeys('43'.repeat(32))
  assert.equal(verifyAttestation(att, {mldsa65PublicKey: other.pq.publicKey, ed25519PublicKey: other.ed.publicKey}).verified, false)
  if (process.versions.openssl >= '3.5') {
    const key = crypto.createPublicKey({key: {kty: 'AKP', alg: 'ML-DSA-65', pub: Buffer.from(keys.pq.publicKey).toString('base64url')}, format: 'jwk'})
    assert.ok(crypto.verify(null, statementBytes(att.statement), key, Buffer.from(att.signatures[0].signature, 'base64')))
  }
  // Same seed, same keys; the treasury addresses are distinct keys from the attestation keys.
  assert.equal(deriveAttestationKeys(SEED).pq.id, keys.pq.id)
  assert.notEqual(keys.solana.address, base58(keys.ed.publicKey))
})

test('audit anchor: the RegisterData bytes on chain are signed with ML-DSA-65; tampered bytes are not attested', async () => {
  const t = settlementApp()
  await paidInvoice(t, {amount: '0.01'})
  await t.settle()
  const audit = await (await t.call('/api/audit')).json()
  const tx = audit.anchors[0].txHash
  const v = await (await t.call('/api/audit/anchors/' + tx)).json()
  assert.equal(v.matches, true)
  assert.equal(v.postQuantum.registerDataMatches, true)
  assert.equal(v.postQuantum.verified, true)
  assert.equal(v.attestation.statement.registerDataHex, audit.anchors[0].payloadHex)
  const keys = await (await t.call('/.well-known/attestation-keys.json')).json()
  assert.equal(keys.mldsa65.sha256, v.postQuantum.keyId)
  const hex = audit.anchors[0].payloadHex
  t.chain.tamper(tx, {registeredData: hex.slice(0, -2) + (hex.endsWith('00') ? '01' : '00')})
  const bad = await (await t.call('/api/audit/anchors/' + tx)).json()
  assert.equal(bad.postQuantum.registerDataMatches, false)
  assert.equal(bad.postQuantum.verified, false)
  t.chain.tamper(tx, {registeredData: 'ff' + hex.slice(2)})
  assert.equal((await (await t.call('/api/audit/anchors/' + tx)).json()).postQuantum.verified, false)
  t.close()
})

test('receipt API: on-chain payment, RegisterData anchor and post-quantum signature all check out', async () => {
  const t = settlementApp()
  const inv = await paidInvoice(t, {amount: '0.01'})
  await t.settle()
  const r = await (await t.call('/api/receipts/' + inv.id)).json()
  assert.equal(r.receipt.invoice, inv.id)
  assert.equal(r.verification.onChain.matches, true)
  assert.equal(r.verification.registerData.matches, true)
  assert.equal(r.verification.postQuantum.verified, true)
  const again = await (await post(t.call, '/api/attest/verify', r.attestation)).json()
  assert.equal(again.verified, true)
  const forged = await (await post(t.call, '/api/attest/verify', {...r.attestation, statement: {...r.attestation.statement, payTo: account(9).address}})).json()
  assert.equal(forged.verified, false)
  t.close()
})

test('settlement: refused before any transfer when the buyer has no ZK proof or no badge', async () => {
  const t = settlementApp()
  const inv = await paidInvoice(t, {amount: '0.01'})
  const res = await post(t.call, '/api/settlements', {invoiceId: inv.id})
  const body = await res.json()
  assert.equal(res.status, 403)
  assert.equal(body.error, 'settlement_gate_zk_age_18')
  assert.equal(t.solana.sent.size, 0)
  assert.equal(t.aa.sent.length, 0)
  const u = settlementApp({withBadge: false})
  const inv2 = await paidInvoice(u, {amount: '0.01', zkSession: verifiedZk(u.store)})
  const b2 = await (await post(u.call, '/api/settlements', {invoiceId: inv2.id})).json()
  assert.equal(b2.error, 'settlement_gate_buyer_badge')
  assert.equal(u.solana.sent.size, 0)
  // An open invoice is not a payment.
  const open = (await (await post(t.call, '/api/invoices', {amount: '0.01'})).json()).invoice
  assert.equal((await (await post(t.call, '/api/settlements', {invoiceId: open.id})).json()).error, 'settlement_gate_payment_final')
  t.close(); u.close()
})

test('settlement: all gates pass -> Base settle() to the CIS-8-bound address at the quoted value, Solana transfer with the Concordium tx in its memo; receipt attested; once per payment', async () => {
  const t = settlementApp()
  const zk = verifiedZk(t.store)
  const inv = await paidInvoice(t, {amount: '0.05', zkSession: zk})
  const res = await post(t.call, '/api/settlements', {invoiceId: inv.id})
  const s = await res.json()
  assert.equal(res.status, 201, JSON.stringify(s))
  assert.equal(s.status, 'SETTLED')
  const paid = (await (await t.call('/api/invoices/' + inv.id)).json())
  const [base, sol] = s.receipt.destinations
  assert.equal(sol.status, 'settled')
  assert.equal(sol.address, solanaAddress(pub.solana))
  assert.equal(sol.amount, '1667', 'the quoted value in lamports')
  assert.ok(sol.memo.includes(paid.txHash))
  assert.equal(sol.matches, true)
  assert.equal(base.status, 'settled')
  assert.equal(base.amount, '100', 'the quoted USD value in micro-tDUSD')
  assert.equal(base.memo, sol.memo)
  assert.deepEqual(t.aa.sent[0], {token: BASE_SETTLEMENT.token, merchant: evmAddress(pub.base).toLowerCase(), amount: '100', memo: base.memo, sender: BASE_SETTLEMENT.treasuryAccount})
  assert.equal(base.dallopayAssetId, 'base:usdc')
  assert.equal(s.receipt.quote.microUsd, '100')
  assert.equal(s.receipt.dallopay.assets['solana:sol'].assetId, 'solana:sol')
  assert.deepEqual(s.receipt.gates.map(g => g.id), ['payment_final', 'seller_badge', 'buyer_badge', 'zk_age_18', 'cis8_solana', 'cis8_base'])
  assert.equal(s.receipt.identity.buyerAgent.agentId, 1981)
  const v = await (await t.call(`/api/settlements/${s.id}/verify`)).json()
  assert.equal(v.attestation.verified, true)
  assert.deepEqual(v.legs.map(l => l.matches), [true, true])
  assert.equal(v.legs[0].memoUsedOnce, true)
  const again = await (await post(t.call, '/api/settlements', {invoiceId: inv.id})).json()
  assert.equal(again.reused, true)
  assert.equal(t.solana.sent.size, 1)
  assert.equal(t.aa.sent.length, 1)
  const audit = await (await t.call('/api/audit')).json()
  const entry = audit.entries.find(e => e.type === 'settlement.completed')
  assert.equal(entry.data.receiptSha256, await sha256Hex(canonicalJson(s.receipt)))
  t.close()
})

test('settlement: an unfunded treasury gives a signed Solana transaction that is not on chain, labelled so', async () => {
  const t = settlementApp({funded: false})
  const inv = await paidInvoice(t, {amount: '0.01', zkSession: verifiedZk(t.store)})
  const s = await (await post(t.call, '/api/settlements', {invoiceId: inv.id})).json()
  assert.equal(s.status, 'SETTLED', 'the Base leg needs no funds')
  const solLeg = s.receipt.destinations.find(l => l.chain === 'Solana devnet')
  assert.equal(solLeg.status, 'signed_for_relay', 'signed, with its transaction id, never called settled')
  assert.match(solLeg.workerRpc, /no record of a prior credit/)
  assert.ok(solLeg.txHash && solLeg.signedTransactionBase64)
  assert.equal(t.solana.sent.size, 0)
  t.close()
})

test('settlement: when the server cannot reach Solana devnet it signs over a caller-read blockhash for anyone to relay; without one the leg is an error', async () => {
  const real = fakeSolana(), refuse = async () => { throw Error('Solana: Your IP or provider is blocked from this endpoint') }
  const blocked = {...real, blockhash: refuse, send: refuse}
  const mk = () => testApp({owners: {[PAYER]: [{tokenId: 1981, status: 'Active', badge: BUYER_BADGE}]},
    record: badge => badge === BUYER_BADGE ? badgeRecord({badge, tokenId: 1981, owner: PAYER, agentWallet: PAYER}) : badgeRecord(),
    extra: {attestationSeed: SEED, settlementKeys: pub, solana: blocked, evm: fakeEvm(), aa: fakeAa({fail: true}), quote: fakeQuote, catalog: fakeCatalog}})
  const t = mk()
  const inv = await paidInvoice(t, {amount: '0.05', zkSession: verifiedZk(t.store)})
  const blockhash = base58(new Uint8Array(32).fill(5))
  const s = await (await post(t.call, '/api/settlements', {invoiceId: inv.id, solanaBlockhash: blockhash})).json()
  assert.equal(s.status, 'SIGNED_FOR_RELAY')
  const leg = s.receipt.destinations.find(l => l.chain === 'Solana devnet')
  assert.equal(leg.status, 'signed_for_relay')
  assert.equal(s.receipt.destinations[0].status, 'error', 'a paymaster refusal is reported, never as settled')
  const tx = Uint8Array.from(atob(leg.signedTransactionBase64), c => c.charCodeAt(0))
  const keys = deriveAttestationKeys(SEED)
  assert.ok(ed25519.verify(tx.slice(1, 65), tx.slice(65), keys.solana.publicKey), 'signed by the treasury key')
  assert.equal(base58(tx.slice(1, 65)), leg.txHash, 'the transaction id is the signature')
  assert.equal(base58(tx.slice(65 + 3 + 1 + 4 * 32, 65 + 3 + 1 + 5 * 32)), blockhash)
  assert.equal(s.attestation.statement.destinations[1].txHash, leg.txHash, 'the signed receipt commits to the transaction id before broadcast')
  assert.equal((await (await post(t.call, '/api/settlements', {invoiceId: inv.id, solanaBlockhash: 'not base58!'})).json()).reused, true)
  // Nobody relayed it yet: the agent will not confirm. After a relay it reads the transfer back and signs what it saw.
  const early = await post(t.call, `/api/settlements/${s.id}/confirm`, {})
  assert.equal((await early.json()).error, 'not_on_chain')
  await real.send(tx)
  const confirmed = await (await post(t.call, `/api/settlements/${s.id}/confirm`, {})).json()
  assert.equal(confirmed.status, 'SETTLED')
  assert.equal(confirmed.relayConfirmation.statement.txHash, leg.txHash)
  assert.equal((await (await post(t.call, '/api/attest/verify', confirmed.relayConfirmation)).json()).verified, true)
  assert.equal(confirmed.attestation.statement.status, 'SIGNED_FOR_RELAY', 'the original signed receipt is not rewritten')
  const u = mk()
  const inv2 = await paidInvoice(u, {amount: '0.05', zkSession: verifiedZk(u.store)})
  assert.equal((await (await post(u.call, '/api/settlements', {invoiceId: inv2.id, solanaBlockhash: '0OIl'})).json()).error, 'invalid_blockhash')
  const s2 = await (await post(u.call, '/api/settlements', {invoiceId: inv2.id})).json()
  assert.equal(s2.receipt.destinations[1].status, 'error')
  t.close(); u.close()
})

test('settlement: a transfer the agent submitted but could not read back keeps its transaction id and is confirmed later, never recorded as an error', async () => {
  const real = fakeSolana()
  const flaky = {...real, waitFinalized: async () => { throw Error('Solana getSignatureStatuses: Too Many Requests') }}
  const t = testApp({owners: {[PAYER]: [{tokenId: 1981, status: 'Active', badge: BUYER_BADGE}]},
    record: badge => badge === BUYER_BADGE ? badgeRecord({badge, tokenId: 1981, owner: PAYER, agentWallet: PAYER}) : badgeRecord(),
    extra: {attestationSeed: SEED, settlementKeys: pub, solana: flaky, evm: fakeEvm(), aa: fakeAa(), quote: fakeQuote, catalog: fakeCatalog}})
  const inv = await paidInvoice(t, {amount: '0.05', zkSession: verifiedZk(t.store)})
  const s = await (await post(t.call, '/api/settlements', {invoiceId: inv.id})).json()
  const leg = s.receipt.destinations.find(l => l.chain === 'Solana devnet')
  assert.deepEqual([leg.status, leg.broadcastBy], ['signed_for_relay', 'agent'])
  assert.ok(real.sent.has(leg.txHash), 'the transfer went out under the id in the signed receipt')
  const confirmed = await (await post(t.call, `/api/settlements/${s.id}/confirm`, {})).json()
  assert.equal(confirmed.relayConfirmation.statement.txHash, leg.txHash)
  t.close()
})

test('settlement quote: the median of the market sources prices the invoice; no source means no settlement', async () => {
  const prices = {'ids=concordium': {concordium: {usd: 0.0021}}, 'CCD-USDT': {data: {price: '0.0020'}}, 'CCD_USDT': [{last: '0.0019'}], 'CCDUSDT': {price: 'oops'},
    'pair=SOLUSD': {result: {SOLUSD: {c: ['60.00']}}}, 'SOL-USDT': {data: {price: '61'}}, 'ids=solana': {solana: {usd: 59}}, 'pair=EURUSD': {result: {ZEURZUSD: {c: ['1.08600']}}}}
  const fetchImpl = async url => { const k = Object.keys(prices).find(k => url.includes(k)); return k ? new Response(JSON.stringify(prices[k])) : new Response('no', {status: 500}) }
  const q = await settlementQuote({asset: 'CCD', amount: '50000', decimals: 6}, {fetchImpl})
  assert.equal(q.rates['CCD/USD'].usd, '0.0020')
  assert.equal(q.rates['CCD/USD'].medianOf, 3)
  assert.deepEqual([q.usdValue, q.microUsd, q.lamports], ['0.0001', '100', '1666'])
  const e = await settlementQuote({asset: 'EUDemo', amount: '250000', decimals: 6}, {fetchImpl})
  assert.deepEqual([e.usdValue, e.microUsd, e.lamports], ['0.2715', '271500', '4525000'])
  await assert.rejects(settlementQuote({asset: 'CCD', amount: '50000', decimals: 6}, {fetchImpl: async () => new Response('down', {status: 503})}), /No market source/)
  const t = settlementApp()
  const down = testApp({owners: {[PAYER]: [{tokenId: 1981, status: 'Active', badge: BUYER_BADGE}]}, record: badge => badge === BUYER_BADGE ? badgeRecord({badge, tokenId: 1981, owner: PAYER, agentWallet: PAYER}) : badgeRecord(),
    extra: {attestationSeed: SEED, settlementKeys: pub, solana: t.solana, evm: fakeEvm(), aa: t.aa, quote: async () => { throw Object.assign(Error('No market source answered'), {status: 503}) }, catalog: fakeCatalog}})
  const inv = await paidInvoice(down, {amount: '0.05', zkSession: verifiedZk(down.store)})
  const r = await post(down.call, '/api/settlements', {invoiceId: inv.id})
  assert.ok(r.status >= 500)
  assert.equal(t.aa.sent.length + t.solana.sent.size, 0)
  t.close(); down.close()
})

test('base settlement: the token address follows from the committed bytecode and the treasury account; a user operation is signed by the treasury owner', () => {
  const build = JSON.parse(readFileSync(new URL('../contracts/build/DalloTestSettlementDollar.json', import.meta.url), 'utf8'))
  assert.equal(tokenAddress(build.bytecode, BASE_SETTLEMENT.treasuryAccount), BASE_SETTLEMENT.token)
  const keys = deriveAttestationKeys(SEED)
  const op = {sender: BASE_SETTLEMENT.treasuryAccount, nonce: '0x1', initCode: '0x', callData: encode.execute(BASE_SETTLEMENT.token, 0n, encode.settle(evmAddress(pub.base), 100n, 'memo')),
    callGasLimit: '0x10000', verificationGasLimit: '0x10000', preVerificationGas: '0x10000', maxFeePerGas: '0x10', maxPriorityFeePerGas: '0x1', paymasterAndData: '0x' + 'f5'.repeat(20)}
  const sig = Buffer.from(signUserOp(op, keys.base.secret).slice(2), 'hex')
  const hash = Buffer.from(userOpHash(op).slice(2), 'hex')
  const digest = keccak_256(Buffer.concat([Buffer.from('\x19Ethereum Signed Message:\n32'), hash]))
  const pubkey = secp256k1.Signature.fromBytes(Uint8Array.from([sig[64] - 27, ...sig.slice(0, 64)]), 'recovered').recoverPublicKey(digest)
  assert.equal(evmAddress(toHex(pubkey.toBytes(false))), keys.base.address)
  assert.notEqual(userOpHash({...op, callData: encode.execute(BASE_SETTLEMENT.token, 0n, encode.settle(evmAddress(pub.base), 101n, 'memo'))}), userOpHash(op), 'the amount is under the signature')
  assert.equal(AA.entryPoint, '0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789')
})

test('solana and base encodings: the treasury signature covers the message; the EVM signer is recovered from the raw transaction', () => {
  const keys = deriveAttestationKeys(SEED)
  const s = signTransfer({secret: keys.solana.secret, publicKey: keys.solana.publicKey, to: solanaAddress(pub.solana), lamports: 1000n, memo: 'm', recentBlockhash: base58(new Uint8Array(32).fill(1))})
  assert.ok(ed25519.verify(base58decode(s.signature), s.message, keys.solana.publicKey))
  assert.equal(base58(base58decode('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')), 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
  const e = signEip1559({secret: keys.base.secret, nonce: 3n, maxPriorityFeePerGas: 1n, maxFeePerGas: 9n, to: evmAddress(pub.base), value: 7n, data: new TextEncoder().encode('memo')})
  const d = decodeSignedTx(e.raw)
  assert.deepEqual([d.from, d.nonce, d.value, d.memo, d.chainId, d.hash], [keys.base.address, '3', '7', 'memo', 84532, e.hash])
})

// ---- Ecosystem seller guard ------------------------------------------------------------------------
const SELLER_WALLET = account(5).address
const card = agentId => JSON.stringify({name: 'Seller', registrations: [{agentId, agentRegistry: `${TESTNET.caip2}:12802.0`}]})
const requiredHeader = (payTo, amount = '10000') => Buffer.from(JSON.stringify({x402Version: 2, resource: {url: 'x'}, accepts: [{scheme: 'exact', network: TESTNET.caip2, amount, asset: 'CCD', payTo, maxTimeoutSeconds: 120, extra: {feePayer: account(6).address}}]})).toString('base64')
function sellerSite({header, cardBody, status = 402}) {
  return async url => {
    const u = new URL(url)
    if (u.pathname === '/.well-known/agent-card.json') return cardBody ? new Response(cardBody, {status: 200}) : new Response('nf', {status: 404})
    return new Response('{}', {status, headers: header ? {'PAYMENT-REQUIRED': header} : {}})
  }
}
async function cardRecord(cardBody, over = {}) {
  const metadataHash = await sha256Hex(new TextEncoder().encode(cardBody))
  return () => badgeRecord({tokenId: 1287, owner: account(4).address, agentWallet: SELLER_WALLET, agentUri: 'https://cards.example/agent.json', metadataHash, ...over})
}

test('seller guard: a registered seller whose payTo is its agent wallet passes; payTo elsewhere is refused before signing', async () => {
  const body = card(1287)
  const resolve = await cardRecord(body)
  const good = await guardSeller('https://seller.example/x402/thing', {sender: PAYER, resolve, fetchImpl: sellerSite({header: requiredHeader(SELLER_WALLET), cardBody: body})})
  assert.equal(good.verdict, 'PASS', JSON.stringify(good.checks.filter(c => !c.pass)))
  assert.equal(good.agent.agentId, 1287)
  const imp = await guardSeller('https://seller.example/x402/thing', {sender: PAYER, resolve, fetchImpl: sellerSite({header: requiredHeader(account(8).address), cardBody: body})})
  assert.equal(imp.code, 'guard_payto_is_agent_wallet')
  // A copied card on another site: same bytes, own payTo -> refused for payTo; changed bytes -> card does not bind the origin.
  const copy = await guardSeller('https://copycat.example/x402', {sender: PAYER, resolve, fetchImpl: sellerSite({header: requiredHeader(account(8).address), cardBody: card(1287) + ' '})})
  assert.equal(copy.verdict, 'BLOCK')
  assert.ok(copy.checks.find(c => c.id === 'card_binds_origin').pass === false)
})

test('seller guard: no x402 v2 header, no agent card, or a price over the mandate are refused (identity and budget reported apart)', async () => {
  const body = card(1287)
  const resolve = await cardRecord(body)
  const raw = await guardSeller('https://seller.example/a', {sender: PAYER, resolve, fetchImpl: sellerSite({header: '{"payTo":"x"}', cardBody: body})})
  assert.equal(raw.code, 'guard_http_402_x402_v2')
  const nocard = await guardSeller('https://seller.example/a', {sender: PAYER, resolve, fetchImpl: sellerSite({header: requiredHeader(SELLER_WALLET)})})
  assert.equal(nocard.code, 'guard_card_names_agent')
  const pricey = await guardSeller('https://seller.example/a', {sender: PAYER, resolve, fetchImpl: sellerSite({header: requiredHeader(SELLER_WALLET, '2000000'), cardBody: body})})
  assert.deepEqual([pricey.verdict, pricey.identity, pricey.budget, pricey.code], ['BLOCK', 'VERIFIED', 'OVER_MANDATE', 'guard_mandate_amount_within_per_purchase_cap'])
  await assert.rejects(guardSeller('http://127.0.0.1/x', {sender: PAYER, resolve}), /https/)
})

test('seller guard over HTTP: /api/interop/check returns the verdict and writes it to the audit log', async () => {
  const body = card(1287)
  const resolve = await cardRecord(body)
  const t = testApp({record: resolve, extra: {interopFetch: sellerSite({header: requiredHeader(SELLER_WALLET), cardBody: body})}})
  const r = await (await post(t.call, '/api/interop/check', {url: 'https://seller.example/x'})).json()
  assert.equal(r.verdict, 'PASS', JSON.stringify(r))
  const audit = await (await t.call('/api/audit')).json()
  assert.equal(audit.entries.at(-1).type, 'interop.checked')
  t.close()
})

// ---- Kill switch on the badge --------------------------------------------------------------------
const CANARY = 'canary-badge-2099'
function canaryApp() {
  const state = {status: 'Active'}
  const solana = fakeSolana(), aa = fakeAa()
  const canary = () => badgeRecord({badge: CANARY, tokenId: 2099, status: state.status, verified: state.status === 'Active', revokedAt: state.status === 'Active' ? null : '2026-12-08T10:00:00.000+00:00',
    revocationReason: state.status === 'Active' ? null : 'kill-switch demo', checks: {...badgeRecord().checks, status_active: state.status === 'Active'}})
  const t = testApp({
    adminToken: 'tok',
    owners: {[PAYER]: [{tokenId: 1981, status: 'Active', badge: BUYER_BADGE}]},
    record: badge => badge === BUYER_BADGE ? badgeRecord({badge, tokenId: 1981, owner: PAYER, agentWallet: PAYER}) : badge === CANARY ? canary() : badgeRecord(),
    extra: {attestationSeed: SEED, settlementKeys: pub, solana, evm: fakeEvm(), aa, quote: fakeQuote, catalog: fakeCatalog}
  })
  return {...t, solana, aa, state}
}

test('kill switch: a seller paid and settled while its badge is Active is refused an invoice, an x402 offer and Base + Solana settlement once the badge is Revoked; nothing is signed', async () => {
  const t = canaryApp()
  const admin = body => t.call('/api/admin/kill-switch', {method: 'PUT', body: JSON.stringify(body), headers: {authorization: 'Bearer tok'}})
  const settled = await paidInvoice(t, {badge: CANARY, amount: '0.05', zkSession: verifiedZk(t.store)})
  assert.equal((await post(t.call, '/api/settlements', {invoiceId: settled.id})).status, 201)
  const pending = await paidInvoice(t, {badge: CANARY, amount: '0.05', zkSession: verifiedZk(t.store)})
  const open = (await (await post(t.call, '/api/invoices', {badge: CANARY, amount: '0.05'})).json()).invoice
  assert.equal((await t.call('/api/kill-switch')).status, 200)
  assert.equal((await (await t.call('/api/kill-switch')).json()).configured, false)
  assert.equal((await t.call('/api/admin/kill-switch', {method: 'PUT', body: JSON.stringify({badge: CANARY})})).status, 401, 'operator token required')
  assert.equal((await admin({badge: CANARY, settledInvoice: settled.id, pendingInvoice: pending.id, openInvoice: open.id})).status, 200)
  const other = (await (await post(t.call, '/api/invoices', {amount: '0.05'})).json()).invoice
  assert.equal((await admin({pendingInvoice: other.id})).status, 400, 'an invoice of another badge is not the canary’s')
  assert.equal((await admin({revokeTx: 'ab'.repeat(32)})).status, 400, 'a transaction the chain does not know is not accepted as the revoke')

  // Armed: nothing is attempted, and the pending payment's gates hold.
  const signedBefore = {aa: t.aa.sent.length, sol: t.solana.sent?.length ?? null, invoices: (await (await t.call('/api/invoices')).json()).length}
  const armed = await (await post(t.call, '/api/kill-switch/run', {})).json()
  assert.equal(armed.state, 'armed')
  assert.equal(armed.attempted, false)
  assert.ok(armed.pending.gates.every(g => g.pass), JSON.stringify(armed.pending.gates))
  assert.equal(armed.before.settlement.destinations.filter(l => l.status === 'settled').length, 2)
  assert.equal(armed.lastRun, null)

  // The owner revokes the badge on chain. No call tells the agent.
  t.state.status = 'Revoked'
  assert.equal((await (await t.call('/api/kill-switch?gates=0')).json()).state, 'tripped')
  const res = await post(t.call, '/api/kill-switch/run', {})
  const tripped = await res.json()
  assert.equal(res.status, 200, JSON.stringify(tripped))
  assert.equal(tripped.attempted, true)
  assert.equal(tripped.canary.revocationReason, 'kill-switch demo')
  const run = tripped.lastRun
  assert.deepEqual([run.invoice.blocked, run.invoice.status, run.invoice.code], [true, 403, 'guard_badge_active'])
  assert.deepEqual([run.payment.blocked, run.payment.status, run.payment.code, run.paymentLive], [true, 403, 'guard_badge_active', true])
  assert.deepEqual([run.settlement.blocked, run.settlement.status, run.settlement.code], [true, 403, 'settlement_gate_seller_badge'])
  assert.deepEqual(run.settlement.legs, [{chain: 'Base Sepolia', signed: false}, {chain: 'Solana devnet', signed: false}])
  assert.equal(tripped.pending.gates.find(g => g.id === 'seller_badge').pass, false)
  assert.ok(tripped.pending.gates.filter(g => g.id !== 'seller_badge').every(g => g.pass), 'only the seller badge gate fails')
  // Nothing new was signed or issued, and the public endpoints refuse the same way.
  assert.equal(t.aa.sent.length, signedBefore.aa)
  if (signedBefore.sol != null) assert.equal(t.solana.sent.length, signedBefore.sol)
  assert.equal((await (await t.call('/api/invoices')).json()).length, signedBefore.invoices)
  const direct = await post(t.call, '/api/settlements', {invoiceId: pending.id})
  assert.equal(direct.status, 403)
  assert.equal((await direct.json()).error, 'settlement_gate_seller_badge')
  assert.equal((await post(t.call, '/api/invoices', {badge: CANARY, amount: '0.05'})).status, 403)
  const kinds = (await (await t.call('/api/audit')).json()).entries.map(e => e.type)
  assert.ok(kinds.includes('killswitch.configured') && kinds.includes('settlement.blocked') && kinds.includes('guard.blocked'))
  // DalloPay's own badge is untouched: its invoices still issue.
  assert.equal((await post(t.call, '/api/invoices', {amount: '0.05'})).status, 201)
  // The first refusal time is kept across runs.
  const again = await (await post(t.call, '/api/kill-switch/run', {})).json()
  assert.equal(again.lastRun.firstRefusalAt, run.firstRefusalAt)
  t.close()
})
