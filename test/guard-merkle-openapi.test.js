// x402-guard (the standalone CLI / SDK), Merkle inclusion proofs and the OpenAPI document.
// Offline: a stub network answers as a seller, its agent card and Concordium's hosted Agent Registry would.
import test from 'node:test'
import assert from 'node:assert/strict'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { testApp, account, addr } from './helpers.js'
import { checkEndpoint, checkCard, decodeBadge, evmAddress, keccak256, formatReport, main, NETWORKS, vouch } from '../packages/guard/x402-guard.mjs'
import { badgeOf } from '../src/registry.js'
import { evmAddress as evmAddressRef, generateSettlementKeys } from '../src/cis8.js'
import { merkleRoot, merkleProof, merkleFold } from '../src/audit.js'
import { agentCard } from '../src/card.js'
import { openapi } from '../src/openapi.js'
import { ANCHORED_CARD, DALLOPAY } from '../src/config.js'
import { AA } from '../src/aa.js'
import { sha256Hex, toHex } from '../src/util.js'
import { verifyProof, leafOf, fold } from '../scripts/verify-proof.mjs'

const SEED = '42'.repeat(32)
const post = (call, path, body = {}) => call(path, {method: 'POST', body: JSON.stringify(body)})
const enc = s => new TextEncoder().encode(s)
const WALLET = account(5).address, OWNER = account(4).address
const keys = generateSettlementKeys()
const EVM_PAYTO = evmAddressRef(keys.base.publicKeyHex)

/** A seller, its card and the registry, as one fetch. `world` fields can be changed between calls. */
function stubWorld(over = {}) {
  const world = {
    agentId: 7, network: 'testnet', status: 'Active', cardBody: null, servedCard: null, payTo: WALLET, x402: 2, httpStatus: 402, extraOffers: [], externalKey: null, badge: null, agentUri: 'https://seller.test/.well-known/agent-card.json',
    registryCalls: 0, ...over
  }
  world.cardBody ??= JSON.stringify({name: 'Seller', registrations: [{agentId: world.agentId, agentRegistry: `${NETWORKS[world.network].caip2}:${NETWORKS[world.network].cis8004}`}]})
  world.fetch = async (url, init = {}) => {
    const u = new URL(String(url))
    if (u.hostname === 'agent-registry-mcp.concordium.com') {
      world.registryCalls++
      const args = JSON.parse(init.body).params.arguments
      const record = {network: args.network, token_address: world.badge ?? badgeOf(args.token_id), token_id: String(args.token_id), token_id_u64: args.token_id, owner_account: OWNER, agent_wallet: WALLET, agent_uri: world.agentUri,
        metadata_hash_hex: await sha256Hex(enc(world.cardBody)), status: world.status, registered_at: '2026-12-01T00:00:00Z',
        external_reference: world.externalKey ? {contract_address: {index: 12801, subindex: 0}, kind: 'Cis8', key: world.externalKey} : null}
      return new Response(JSON.stringify({jsonrpc: '2.0', id: 1, result: {content: [{type: 'text', text: JSON.stringify(record)}], isError: false}}), {status: 200})
    }
    if (u.pathname === '/.well-known/agent-card.json') return new Response(world.servedCard ?? world.cardBody, {status: 200})
    if (world.httpStatus !== 402) return new Response('{"ok":true}', {status: world.httpStatus})
    const accepts = [{scheme: 'exact', network: NETWORKS[world.network].caip2, amount: '10000', asset: 'CCD', payTo: world.payTo, maxTimeoutSeconds: 120, extra: {feePayer: account(6).address}}, ...world.extraOffers]
    const required = Buffer.from(JSON.stringify({x402Version: world.x402, resource: {url: u.href}, accepts})).toString('base64')
    return new Response('{}', {status: 402, headers: world.x402 === 2 ? {'PAYMENT-REQUIRED': required} : {}})
  }
  return world
}
const guard = (world, opts = {}) => checkEndpoint('https://seller.test/paid', {fetch: world.fetch, ...opts})
const failed = r => r.checks.filter(c => !c.pass).map(c => c.id)

test('x402-guard primitives: Keccak-256 and the EVM address match the reference; badges decode to their registry and agent id', async () => {
  for (const msg of ['', 'abc', 'x'.repeat(135), 'x'.repeat(136), 'x'.repeat(137), 'y'.repeat(1000)]) assert.equal(toHex(keccak256(enc(msg))), toHex(keccak_256(enc(msg))), `keccak of ${msg.length} bytes`)
  assert.equal(toHex(keccak256(new Uint8Array())), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470')
  assert.equal(evmAddress(keys.base.publicKeyHex), EVM_PAYTO.toLowerCase())
  assert.deepEqual(await decodeBadge(DALLOPAY.badge), {contract: '12802.0', agentId: 1776})
  assert.deepEqual(await decodeBadge('Mf22oVsbu3vf4Jb1cga49'), {contract: '10082.0', agentId: 5120}, 'the mainnet registry')
  assert.deepEqual(await decodeBadge(badgeOf(7)), {contract: '12802.0', agentId: 7})
  await assert.rejects(decodeBadge(DALLOPAY.badge.slice(0, -1) + (DALLOPAY.badge.endsWith('U') ? 'V' : 'U')), /checksum/)
})

test('x402-guard: a seller whose card bytes hash to the on-chain value and whose payTo is its agent wallet passes', async () => {
  const world = stubWorld()
  const r = await guard(world)
  assert.equal(r.verdict, 'PASS', JSON.stringify(failed(r)))
  assert.deepEqual([r.agent.agentId, r.agent.network, r.agent.registry, r.card.matchesOnChain], [7, 'testnet', '<12802,0>', true])
  assert.equal(r.payable.length, 1)
  assert.equal(r.payable[0].by, 'CIS-8004 agent wallet')
  assert.match(formatReport(r), /\nPASS$/)
  // The same seller with its badge in the mainnet registry <10082,0>.
  const main = stubWorld({network: 'mainnet', badge: 'Mf22oVsbu3vf4Jb1cga49', agentId: 5120})
  const m = await guard(main)
  assert.equal(m.verdict, 'PASS', JSON.stringify(failed(m)))
  assert.equal(m.agent.registry, '<10082,0>')
})

test('x402-guard, the one-byte card check: a single changed byte in the served card fails; so do a revoked badge, a swapped payTo and a forged badge', async () => {
  const world = stubWorld()
  const body = world.cardBody
  // One byte: a space appended, or one character changed.
  for (const served of [body + ' ', body.replace('Seller', 'Sellar')]) {
    world.servedCard = served
    const r = await guard(world)
    assert.equal(r.verdict, 'FAIL')
    assert.equal(r.code, 'card_hash_on_chain', 'the hash check is the first to fail')
    assert.equal(r.payable.length, 0, 'no payment option is vouched without an established identity')
  }
  world.servedCard = null
  assert.equal((await guard(world)).verdict, 'PASS')

  const revoked = await guard(stubWorld({status: 'Revoked'}))
  assert.deepEqual([revoked.verdict, revoked.code], ['FAIL', 'badge_active'])
  const swapped = await guard(stubWorld({payTo: addr(9)}))
  assert.equal(swapped.verdict, 'FAIL')
  assert.deepEqual(failed(swapped), ['payto_vouched', 'payto_no_mismatch'])
  assert.equal(swapped.options[0].state, 'mismatch')
  assert.equal(swapped.options[0].expected, WALLET)
  // A badge token that belongs to another contract than the official registry of that network.
  const forged = await guard(stubWorld({badge: 'Mf22oVsbu3vf4Jb1cga49'}))
  assert.deepEqual([forged.verdict, forged.code], ['FAIL', 'badge_official'])
  // A card that names a registry this tool does not know.
  const foreign = await guard(stubWorld({cardBody: JSON.stringify({registrations: [{agentId: 7, agentRegistry: 'ccd:4221332d34e1694168c2a0c0b3fd0f27:99999.0'}]})}))
  assert.equal(foreign.code, 'card_names_agent')
  assert.equal((await guard(stubWorld({httpStatus: 200}))).code, 'http_402')
  assert.equal((await guard(stubWorld({x402: 1}))).code, 'x402_v2')
})

test('x402-guard: an EVM payTo is vouched only when it is the address of the key the badge binds in CIS-8; other networks are reported as unbound', async () => {
  const externalKey = {namespace: 'eip155:8453', key_type: 'secp256k1-uncompressed', public_key_hex: keys.base.publicKeyHex}
  const base = payTo => ({scheme: 'exact', network: 'eip155:8453', amount: '1000', asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', payTo})
  const good = await guard(stubWorld({externalKey, extraOffers: [base(EVM_PAYTO), {scheme: 'exact', network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', amount: '1000', asset: 'USDC', payTo: 'So1anaPayee'}]}))
  assert.equal(good.verdict, 'PASS', JSON.stringify(failed(good)))
  assert.deepEqual(good.options.map(o => o.state), ['vouched', 'vouched', 'unbound'])
  assert.match(good.warnings[0], /1 option\(s\) on networks the badge binds no address for/)
  const bad = await guard(stubWorld({externalKey, extraOffers: [base('0x' + '11'.repeat(20))]}))
  assert.deepEqual([bad.verdict, bad.code], ['FAIL', 'payto_no_mismatch'])
  assert.equal(vouch(base(EVM_PAYTO), {network: 'testnet', externalKey: {namespace: 'eip155:8453', keyType: 'secp256k1-uncompressed', publicKeyHex: keys.base.publicKeyHex}}).state, 'vouched')
  // Policy: the vouched option must fit the amount cap.
  const capped = await guard(stubWorld(), {maxAmount: '9999'})
  assert.deepEqual([capped.verdict, capped.code], ['FAIL', 'policy_max_amount'])
  assert.equal((await guard(stubWorld(), {maxAmount: '10000'})).verdict, 'PASS')
})

test('x402-guard card command and CLI: PASS for identical bytes, FAIL for one changed byte, exit codes 0 / 1 / 2', async () => {
  const world = stubWorld()
  const ok = await checkCard({agentId: 7}, {fetch: world.fetch})
  assert.equal(ok.verdict, 'PASS', JSON.stringify(failed(ok)))
  world.servedCard = world.cardBody + '\n'
  const off = await checkCard({agentId: 7}, {fetch: world.fetch})
  assert.deepEqual([off.verdict, off.code], ['FAIL', 'card_hash_on_chain'])
  const elsewhere = await checkCard({agentId: 7, url: 'https://copy.test/.well-known/agent-card.json'}, {fetch: stubWorld().fetch})
  assert.equal(elsewhere.code, 'card_url_anchored')
  await assert.rejects(checkCard({agentId: 7, network: 'devnet'}), /testnet or mainnet/)
  const out = []
  assert.equal(await main([], {log: l => out.push(l)}), 2)
  assert.match(out[0], /x402-guard check <url>/)
  assert.equal(await main(['help'], {log: () => {}}), 0)
  const real = globalThis.fetch
  try {
    globalThis.fetch = stubWorld().fetch
    assert.equal(await main(['check', 'https://seller.test/paid', '--json'], {log: l => out.push(l)}), 0)
    assert.equal(JSON.parse(out.at(-1)).verdict, 'PASS')
    globalThis.fetch = stubWorld({status: 'Revoked'}).fetch
    assert.equal(await main(['card', '7'], {log: () => {}}), 1)
    assert.equal(await main(['check', 'not a url'], {log: () => {}, error: () => {}}), 2)
  } finally { globalThis.fetch = real }
})

test('the agent card the Worker serves hashes, byte for byte, to the value anchored on chain for badge #1776; one changed byte is caught', async () => {
  const t = testApp({extra: {publicUrl: ANCHORED_CARD.publicUrl}})
  const res = await t.call('/.well-known/agent-card.json')
  const bytes = new Uint8Array(await res.arrayBuffer())
  assert.equal(await sha256Hex(bytes), ANCHORED_CARD.sha256, 'the HTTP response bytes, not a re-serialization')
  assert.equal(new TextDecoder().decode(bytes), agentCard(ANCHORED_CARD.publicUrl))
  // The guard's card check against a registry that holds the anchored hash: these bytes pass, a flipped byte fails.
  const registry = served => async (url, init) => String(url).includes('agent-registry-mcp') ? new Response(JSON.stringify({result: {content: [{type: 'text', text: JSON.stringify({network: 'testnet', token_address: DALLOPAY.badge, token_id_u64: 1776,
    owner_account: DALLOPAY.merchantAccount, agent_wallet: DALLOPAY.merchantAccount, agent_uri: ANCHORED_CARD.uri, metadata_hash_hex: ANCHORED_CARD.sha256, status: 'Active'})}]}}))
    : new Response(served, {status: 200})
  assert.equal((await checkCard({agentId: 1776}, {fetch: registry(bytes)})).verdict, 'PASS')
  const flipped = Uint8Array.from(bytes); flipped[100] ^= 1
  const bad = await checkCard({agentId: 1776}, {fetch: registry(flipped)})
  assert.deepEqual([bad.verdict, bad.code], ['FAIL', 'card_hash_on_chain'])
  t.close()
})

test('guard over HTTP: /api/guard/check runs the same file, writes the verdict to the audit log and refuses private hosts', async () => {
  const world = stubWorld()
  const t = testApp({extra: {interopFetch: world.fetch}})
  const res = await post(t.call, '/api/guard/check', {url: 'https://seller.test/paid'})
  const r = await res.json()
  assert.equal(res.status, 200, JSON.stringify(r))
  assert.equal(r.verdict, 'PASS')
  assert.equal(r.tool, 'x402-guard')
  assert.match(r.cli, /^npx github:Xx1132\/dallopay-concordium-agent check /)
  const audit = await (await t.call('/api/audit')).json()
  assert.deepEqual([audit.entries.at(-1).type, audit.entries.at(-1).data.verdict, audit.entries.at(-1).data.agentId], ['guard.checked', 'PASS', 7])
  assert.equal((await post(t.call, '/api/guard/check', {url: 'http://127.0.0.1/x'})).status, 400)
  assert.equal((await post(t.call, '/api/guard/check', {url: 'https://seller.test/paid', maxAmount: '1e3'})).status, 400)
  const card = await (await t.call('/api/guard/card?agent=7')).json()
  assert.equal(card.verdict, 'PASS')
  assert.equal((await t.call('/api/guard/card?agent=x')).status, 400)
  const runs = await (await t.call('/api/interop/runs')).json()
  assert.equal(runs.recorded, true)
  assert.ok('production' in runs)
  t.close()
})

test('Merkle proofs: for every tree size and leaf the path folds to the root; a wrong leaf, sibling or side does not', async () => {
  const hashes = []
  for (let n = 1; n <= 21; n++) {
    hashes.push(await sha256Hex('leaf ' + n))
    const root = await merkleRoot(hashes)
    for (let i = 0; i < n; i++) {
      const path = await merkleProof(hashes, i)
      assert.equal(path.length, Math.ceil(Math.log2(n)), `depth for ${n} leaves`)
      assert.equal(await merkleFold(hashes[i], path), root, `leaf ${i} of ${n}`)
      assert.equal(fold(hashes[i], path), root, 'the outside verifier folds to the same root')
    }
  }
  const path = await merkleProof(hashes, 5), root = await merkleRoot(hashes)
  assert.notEqual(await merkleFold(hashes[6], path), root)
  assert.notEqual(await merkleFold(hashes[5], [{...path[0], hash: hashes[9]}, ...path.slice(1)]), root)
  assert.notEqual(await merkleFold(hashes[5], [{...path[0], position: path[0].position === 'left' ? 'right' : 'left'}, ...path.slice(1)]), root)
  await assert.rejects(merkleProof(hashes, 21), /out of range/)
})

test('inclusion proof API: a paid invoice’s receipt entry is proven against the RegisterData anchor; tampering with the entry, the path or the chain is caught', async () => {
  const t = testApp({extra: {attestationSeed: SEED}})
  const pay = async amount => {
    const inv = (await (await post(t.call, '/api/invoices', {amount})).json()).invoice
    const signed = await (await post(t.call, '/api/demo/payer/sign', {invoiceId: inv.id})).json()
    assert.equal((await t.call(`/x402/invoices/${inv.id}`, {headers: {'PAYMENT-SIGNATURE': signed.paymentSignature}})).status, 200)
    await t.settle()
    return inv
  }
  const first = await pay('0.01'), second = await pay('0.02')
  const readTx = h => t.chain.status(h)
  for (const inv of [first, second]) {
    const res = await t.call('/api/audit/merkle-proof?id=' + inv.id)
    const p = await res.json()
    assert.equal(res.status, 200, JSON.stringify(p))
    assert.equal(p.anchored, true)
    assert.deepEqual([p.entry.type, p.entry.data.invoice, p.receipt.invoice], ['payment.settled', inv.id, inv.id])
    assert.equal(leafOf(p.entry), p.leaf)
    assert.match(p.anchor.explorer, /^https:\/\/ccdexplorer\.io\/testnet\/transaction\/[0-9a-f]{64}$/)
    const v = await verifyProof(p, {readTx})
    assert.equal(v.ok, true, JSON.stringify(v.checks.filter(c => !c.pass)))
    assert.equal(v.root, p.anchor.merkle)
  }
  // The first receipt is proven against the first anchor that covers it, and stays so after the log grew.
  const p1 = await (await t.call('/api/audit/merkle-proof?id=' + first.id)).json()
  const p2 = await (await t.call('/api/audit/merkle-proof?id=' + second.id)).json()
  assert.ok(p1.treeSize < p2.treeSize)
  // The same entry by its sequence number, its payment transaction and its hash.
  for (const id of [String(p1.entry.seq), p1.receipt.txHash, p1.entry.hash]) assert.equal((await (await t.call('/api/audit/merkle-proof?id=' + id)).json()).leaf, p1.leaf, id)
  assert.equal((await t.call('/api/audit/merkle-proof?id=DP-00000000-0000-0000-0000-000000000000')).status, 404)
  assert.equal((await t.call('/api/audit/merkle-proof?id=nonsense')).status, 400)

  const copy = () => JSON.parse(JSON.stringify(p2))
  const amount = copy(); amount.entry.data.amount = '1'
  assert.equal((await verifyProof(amount, {readTx})).ok, false, 'an edited receipt is not the leaf')
  const sibling = copy(); sibling.path[0].hash = 'ab'.repeat(32)
  assert.equal((await verifyProof(sibling, {readTx})).ok, false)
  const moved = copy(); moved.leafIndex += 1
  assert.equal((await verifyProof(moved, {readTx})).ok, false, 'the path must be the one of this index')
  const forgedRoot = copy(); forgedRoot.root = 'cd'.repeat(32)
  assert.equal((await verifyProof(forgedRoot, {readTx})).ok, false)
  // The chain is what decides: other bytes on chain, or a server that lies about its anchor.
  t.chain.tamper(p2.anchor.txHash, {registeredData: p1.anchor.registerDataHex})
  assert.equal((await verifyProof(p2, {readTx})).ok, false)
  t.chain.tamper(p2.anchor.txHash, {registeredData: p2.anchor.registerDataHex})
  assert.equal((await verifyProof(p2, {readTx})).ok, true)
  // An entry written after the latest anchor has a path but no chain root yet, and says so.
  const late = await (await t.call('/api/audit/merkle-proof?id=' + (await (await t.call('/api/audit')).json()).head.seq)).json()
  assert.deepEqual([late.anchored, late.anchor.pending], [false, true])
  assert.equal((await verifyProof(late, {readTx})).ok, false)
  t.close()
})

test('OpenAPI: /openapi.json is served, and every path it lists is routed by the app', async () => {
  const world = stubWorld()
  const up = {evm: {call: async () => '0x2a'}, solana: {call: async () => 777}, aa: {rpc: async () => [AA.entryPoint]}}
  const t = testApp({extra: {attestationSeed: SEED, interopFetch: world.fetch, healthTtlMs: 0, doctorFetch: async () => new Response('{"badge":{"verdict":"verified"},"proof":null}'), ...up}})
  const res = await t.call('/openapi.json')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /application\/json/)
  const doc = await res.json()
  assert.deepEqual(doc, JSON.parse(JSON.stringify(openapi('https://agent.test'))))
  assert.equal(doc.openapi, '3.1.0')
  assert.equal(doc.servers[0].url, 'https://agent.test')
  const sample = {id: 'DP-00000000-0000-0000-0000-000000000000', tx: 'ab'.repeat(32), tokenId: 'TUSD', badge: DALLOPAY.badge, session: 'ab'.repeat(16), settlement: 'DS-00000000-0000-0000-0000-000000000000', account: addr(77)}
  const query = {'/api/cis8': '?chain=base&key=04ab', '/api/guard/card': '?agent=7', '/api/audit/merkle-proof': '?id=1', '/api/wallet/pin-plan': '?account=' + addr(77), '/api/wallet/pin-result': '?account=' + addr(77) + '&tx=' + 'ab'.repeat(32)}
  let operations = 0
  for (const [path, methods] of Object.entries(doc.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      operations++
      assert.ok(operation.summary && operation.tags?.length === 1 && operation.responses, `${method} ${path} is described`)
      const url = path.replace(/\{(\w+)\}/g, (_, k) => sample[k]) + (query[path] ?? '')
      const r = await t.call(url, method === 'get' ? {} : {method: method.toUpperCase(), body: path === '/mcp' ? JSON.stringify({jsonrpc: '2.0', id: 1, method: 'tools/list'}) : JSON.stringify({url: 'https://seller.test/paid', invoiceId: sample.id})})
      const text = await r.text()
      assert.ok(!(r.status === 404 && /"error": "not_found"/.test(text)), `${method.toUpperCase()} ${path} is not routed (HTTP ${r.status})`)
    }
  }
  assert.ok(operations >= 40, String(operations))
  // The payment error codes in the document are the ones the code can answer.
  const { PAYMENT_ERRORS } = await import('../src/proof.js')
  assert.deepEqual([...doc.components.schemas.PaymentError.enum].sort(), Object.keys(PAYMENT_ERRORS).sort())
  // Public routes of the app that a reader would look for are in the document.
  for (const path of ['/x402/pay', '/.well-known/concordium-proof.json', '/api/x402-doctor', '/api/wallet/pin-plan', '/api/invoices', '/x402/invoices/{id}', '/api/guard/check', '/api/audit/merkle-proof', '/api/audit/export', '/api/health', '/api/settlements', '/api/demo/replay', '/openapi.json']) assert.ok(doc.paths[path], path)
  t.close()
})
