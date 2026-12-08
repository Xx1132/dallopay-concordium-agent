// The DalloPay Trusted Payment Agent as one fetch handler, shared by the Cloudflare Worker
// (Durable Object) and the Node server. `api` holds the operations; HTTP routes and MCP tools
// are thin wrappers around it.
import { AccountAddress } from '@concordium/web-sdk'
import { TESTNET, DALLOPAY, LIMITS, BASE_SETTLEMENT, txUrl } from './config.js'
import { HttpError, parseCcd, formatCcd, nowSeconds, toHex, fromHex, sha256Hex, canonicalJson } from './util.js'
import * as registry from './registry.js'
import { preflight } from './guard.js'
import { createAuditLog, GENESIS, merkleProof, merkleFold } from './audit.js'
import { auditAnchorPayload, decodeAuditAnchor, registerData, verifyRegisteredData } from './anchor.js'
import { createFacilitator, createPaymentPayload, headers as x402h, paymentRequired, requirementsFor, sameRequirements, pltInfo, listPlts, pltTransferFromNode } from './x402.js'
import { renderUi } from './ui.js'
import { renderDeck } from './deck.js'
import { agentCard, buyerCard, buyerCard2, canaryCard } from './card.js'
import { handleMcp } from './mcp-http.js'
import { deriveAttestationKeys, signStatement, verifyAttestation, keyAnchorBytes, publicAttestationKeys, KEY_ANCHOR_PREFIX } from './attest.js'
import { createSettlement } from './settlement.js'
import { createSolana } from './solana.js'
import { createEvm } from './evm.js'
import { createAa, AA } from './aa.js'
import { PAYMENT_ERRORS, checkSignedPayment, checkTransferProof, signedPaymentFacts, nonceKey, txKey } from './proof.js'
import { settlementQuote, dallopayAssets } from './quote.js'
import { guardSeller, sellerUrl } from './interop.js'
import { INTEROP_RECORD } from './interop-record.js'
import { PRODUCTION_INTEROP } from './interop-production.js'
import { checkEndpoint, checkCard, NETWORKS as GUARD_NETWORKS, VERSION as GUARD_VERSION } from '../packages/guard/x402-guard.mjs'
import { openapi } from './openapi.js'
import { SELLER_PROOF } from './seller-proof.js'
import { judgeCard } from './card.js'

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body, (k, v) => typeof v === 'bigint' ? v.toString() : v, 2), {
  status, headers: {'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*',
    'access-control-expose-headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE', ...extra}})

function timingSafeEqual(a, b) {
  let diff = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

// A direct payment carries the invoice id as its memo. Concordium wallets encode a text memo as a CBOR
// text string; a raw UTF-8 memo is accepted too.
const memoHexFor = id => { const b = new TextEncoder().encode(id); return toHex(Uint8Array.from([0x78, b.length, ...b])) }
const memoMatches = (hex, id) => { const h = String(hex ?? '').toLowerCase(); return h === memoHexFor(id) || h === toHex(new TextEncoder().encode(id)) }

function formatUnits(units, decimals) {
  const n = BigInt(units), d = Number(decimals), base = 10n ** BigInt(d)
  const frac = d ? (n % base).toString().padStart(d, '0').replace(/0+$/, '') : ''
  return (n / base).toString() + (frac ? '.' + frac : '')
}

export function createApp({store, chain, sponsor, payer, publicUrl, settlementKeys = {}, reg = registry, zk = null, background = p => p.catch(() => {}), plt = {info: pltInfo, list: listPlts}, adminToken = null,
  attestationSeed = null, solana = createSolana(), evm = createEvm(), aa = createAa({evm}), baseSettlement = BASE_SETTLEMENT, quote = settlementQuote, catalog = dallopayAssets, interopFetch = (...a) => fetch(...a), healthTtlMs = 15000, doctorFetch = (...a) => fetch(...a), doctorTtlMs = 1800000}) {
  const audit = createAuditLog(store, {agent: {badge: DALLOPAY.badge, agentId: DALLOPAY.agentId}})
  // Post-quantum attestations (ML-DSA-65 + Ed25519) and the cross-chain settlement treasury keys.
  const keys = attestationSeed ? deriveAttestationKeys(attestationSeed) : null
  store.sql.all('CREATE TABLE IF NOT EXISTS attestations (subject TEXT PRIMARY KEY, body TEXT NOT NULL, created INTEGER NOT NULL)')
  const publicKeys = () => keys && {mldsa65PublicKey: keys.pq.publicKey, ed25519PublicKey: keys.ed.publicKey}
  /** Sign a statement once per subject and keep it: the same subject always returns the same attestation. */
  function attest(subject, statement) {
    if (!keys) return null
    const row = store.one('SELECT body, created FROM attestations WHERE subject=?', subject)
    if (row) return {...JSON.parse(row.body), signedAt: new Date(Number(row.created) * 1000).toISOString()}
    const att = signStatement(keys, statement)
    const created = nowSeconds()
    store.sql.all('INSERT INTO attestations(subject,body,created) VALUES (?,?,?) ON CONFLICT(subject) DO NOTHING', subject, JSON.stringify(att), created)
    return {...att, signedAt: new Date(created * 1000).toISOString()}
  }
  const checkAttestation = att => att && keys ? verifyAttestation(att, publicKeys()) : {mldsa65: false, ed25519: false, verified: false, reason: 'no attestation keys on this deployment'}
  const anchorStatement = ({seq, head, merkle, payloadHex}) => ({type: 'dallopay.audit-anchor.v1', agentId: DALLOPAY.agentId, auditSeq: seq, head, merkle, registerDataHex: payloadHex})
  const receiptStatement = inv => ({type: 'dallopay.payment-receipt.v1', agentId: DALLOPAY.agentId, invoice: inv.id, asset: inv.asset, amount: inv.amount, decimals: inv.decimals,
    payTo: inv.payTo, payer: inv.payer, network: TESTNET.caip2, txHash: inv.txHash, block: inv.block, settled: inv.settled})
  const keyAnchor = () => { const r = store.one("SELECT v FROM settings WHERE k='pq_key_anchor'"); return r ? JSON.parse(r.v) : null }
  const facilitator = sponsor ? createFacilitator({address: sponsor.address, signer: sponsor.signer, chain, tokenDecimals: async id => (await plt.info(id)).decimals}) : null
  const resolve = badge => reg.resolveBadge(badge)

  const publicInvoice = (inv, base = publicUrl) => inv && {
    ...inv, direct: inv.asset === 'CCD' ? {payTo: inv.payTo, amountCcd: formatCcd(inv.amount), memoText: inv.id, memoHex: memoHexFor(inv.id)} : null, amountDisplay: inv.asset === 'CCD' ? formatCcd(inv.amount) + ' CCD' : `${formatUnits(inv.amount, inv.decimals)} ${inv.asset} (${inv.amount} units)`,
    x402Url: `${base}/x402/invoices/${inv.id}`, explorer: inv.txHash ? txUrl(inv.txHash) : null
  }

  async function crossChainFor(record) {
    const out = []
    for (const kind of ['base', 'solana']) {
      if (settlementKeys[kind]) out.push({kind, ...(await reg.verifyCrossChainLink(record, kind, settlementKeys[kind]))})
    }
    return out
  }

  async function anchorNow(reason) {
    if (!sponsor) throw new HttpError(503, 'anchoring_disabled', 'No agent signing key configured on this deployment')
    const head = await audit.head()
    const last = store.one('SELECT * FROM anchors ORDER BY id DESC LIMIT 1')
    if (last && Number(last.audit_seq) === head.seq && last.status !== 'failed') return {...last, reused: true}
    const data = auditAnchorPayload({seq: head.seq, head: head.head, merkle: head.merkle, agentId: DALLOPAY.agentId})
    const created = nowSeconds()
    const row = store.sql.all('INSERT INTO anchors(audit_seq,head,merkle,payload_hex,status,created) VALUES (?,?,?,?,?,?) RETURNING id', head.seq, head.head, head.merkle, toHex(data), 'submitting', created)[0]
    try {
      const {txHash} = await registerData({chain, sender: sponsor.address, signer: sponsor.signer, data})
      store.sql.all('UPDATE anchors SET tx_hash=?, status=? WHERE id=?', txHash, 'submitted', row.id)
      const fin = await chain.waitFinal(txHash, 90000)
      store.sql.all('UPDATE anchors SET status=?, block=? WHERE id=?', fin.outcome === 'success' ? 'finalized' : 'failed', fin.block, row.id)
      const attestation = attest('anchor-seq:' + head.seq, anchorStatement({seq: head.seq, head: head.head, merkle: head.merkle, payloadHex: toHex(data)}))
      await audit.append('audit.anchored', {reason, anchoredSeq: head.seq, head: head.head, merkle: head.merkle, tx: txHash, block: fin.block, pqKeyId: keys?.pq.id ?? null})
      return {id: Number(row.id), auditSeq: head.seq, head: head.head, merkle: head.merkle, txHash, block: fin.block, explorer: txUrl(txHash), payloadHex: toHex(data), attestation}
    } catch (error) {
      chain.releaseNonce?.(sponsor.address)
      store.sql.all('UPDATE anchors SET status=? WHERE id=? AND status!=?', 'failed', row.id, 'finalized')
      throw error
    }
  }

  // Kill switch (human oversight, EU AI Act Art. 14): an operator stops every path that can move
  // money or sponsor a fee. Reads and audit verification keep working; the switch itself is audited.
  const haltState = () => {
    const r = store.one("SELECT v, updated FROM settings WHERE k='halt'")
    const v = r ? JSON.parse(r.v) : null
    return v?.halted ? {halted: true, reason: v.reason ?? null, since: Number(r.updated)} : {halted: false}
  }
  const killConfig = () => { const r = store.one("SELECT v FROM settings WHERE k='kill_switch'"); return r ? JSON.parse(r.v) : null }
  const saveSetting = (k, v) => store.sql.all('INSERT INTO settings(k,v,updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated=excluded.updated', k, JSON.stringify(v), nowSeconds())
  const assertRunning = () => {
    const h = haltState()
    if (h.halted) throw new HttpError(503, 'agent_halted', 'The operator has halted this agent: no invoices, signatures or sponsored payments' + (h.reason ? ` (${h.reason})` : ''))
  }

  const settlement = keys ? createSettlement({store, chain, audit, reg, resolve, keys, solana, evm, aa, baseSettlement, quote, catalog, settlementKeys,
    accountBadge: account => registry.accountBadge(account, {resolve, owned: reg.agentsOwnedBy ?? (async () => [])}),
    anchorLater: reason => background(anchorNow(reason).catch(() => {})), pltTransfer: pltTransferFromNode, attest}) : null
  const needSettlement = () => { if (!settlement) throw new HttpError(503, 'settlement_disabled', 'No attestation seed configured on this deployment'); return settlement }

  // ---- Anti-replay and strict proof checks ------------------------------------------------------
  const iso = seconds => new Date(Number(seconds) * 1000).toISOString()
  /** A proof that already settled another invoice: refused from the ledger, and written to the audit log. */
  async function replayBlocked(inv, {method, presented, held}) {
    const entry = await audit.append('payment.replay_blocked', {invoice: inv.id, method, presented, settledInvoice: held.invoice, settledTx: held.txHash, recordedAt: iso(held.recorded)})
    return {ok: false, status: 402, error: 'payment_replayed', code: 'payment_replayed', message: PAYMENT_ERRORS.payment_replayed,
      details: {settledInvoice: held.invoice, settledTransaction: held.txHash, settledExplorer: held.txHash ? txUrl(held.txHash) : null, settledAt: iso(held.recorded), audit: entry.seq,
        checks: [{id: 'proof_unused', label: 'This payment proof has not settled another invoice', pass: false, detail: 'it settled ' + held.invoice + ' at ' + iso(held.recorded)}]}}
  }
  /**
   * Accept a transfer the payer sent itself as the payment of one invoice. The replay ledger answers
   * first (no chain read for a reused hash); then one independent wallet-proxy read is compared field
   * by field: finality, outcome, recipient, exact BigInt amount, memo, sender.
   */
  async function acceptTransfer(inv, hash, {method, claimedPayer = null}) {
    const used = store.proof(txKey(hash))
    if (used) return replayBlocked(inv, {method, presented: txKey(hash), held: used})
    if (inv.asset !== 'CCD') return {ok: false, status: 400, error: 'direct_ccd_only', message: 'A transaction-hash proof is accepted for CCD invoices; PLT invoices are paid with a signed sponsored transaction'}
    const s = await chain.status(hash)
    const v = checkTransferProof(inv, s, {memoMatches: memoMatches(s.memo, inv.id), claimedPayer})
    const checks = [{id: 'proof_unused', label: 'This payment proof has not settled another invoice', pass: true, detail: 'first use of this transaction hash'}, ...v.checks]
    if (!v.ok) {
      const entry = await audit.append('payment.rejected', {invoice: inv.id, method, tx: hash, reason: v.code, failed: v.checks.filter(c => !c.pass).map(c => c.id)})
      return {ok: false, status: 402, error: v.code, message: v.message, details: {checks, audit: entry.seq}}
    }
    if (!store.lockInvoice(inv.id)) return {ok: false, status: 409, error: 'invoice_not_open', message: 'Invoice is not open'}
    const held = store.claimProofs([txKey(hash)], {invoice: inv.id, method, txHash: hash, payer: s.sender})
    if (held) { store.unlockInvoice(inv.id); return replayBlocked(inv, {method, presented: txKey(hash), held}) }
    store.finishInvoice(inv.id, {payer: s.sender, txHash: hash, block: s.blockHashes?.[0] ?? null, settled: nowSeconds()})
    const entry = await audit.append('payment.settled', {invoice: inv.id, method, tx: hash, payer: s.sender, payTo: inv.payTo, amount: inv.amount, asset: 'CCD', payerFeeMicroCcd: s.cost ?? null})
    attest('receipt:' + inv.id, receiptStatement(store.invoice(inv.id)))
    background(anchorNow('payment.settled').catch(() => {}))
    return {ok: true, checks, receipt: {...publicInvoice(store.invoice(inv.id)), payerFeeMicroCcd: s.cost ?? null, audit: entry.seq}}
  }
  let healthCache = null
  const DOCTOR = 'https://x402-doctor.fizzl.eu/api/v1/concordium/seller'
  const INDEXER_AGENTS = owner => `${TESTNET.indexer}/agents?owner=${encodeURIComponent(owner)}&limit=50&network=${TESTNET.name}`
  const judgeCardUrl = account => `${publicUrl}/agents/judge/${account}/agent-card.json`
  const normalizeAccount = a => { try { return AccountAddress.toBase58(AccountAddress.fromBase58(String(a ?? '').trim())) } catch { throw new HttpError(400, 'invalid_account', 'Expected a Concordium account address') } }
  /** The standing invoice behind /x402/pay: reused until it is paid or has less than five minutes left. */
  async function standingInvoice() {
    const cur = store.one("SELECT v FROM settings WHERE k='standing_invoice'")
    const id = cur ? JSON.parse(cur.v).id : null
    const inv = id ? store.invoice(id) : null
    if (inv && inv.status === 'OPEN' && inv.expires - nowSeconds() > 300) return inv
    const fresh = await api.createInvoice({badge: DALLOPAY.badge, amount: '0.01', description: 'DalloPay standing x402 resource: 0.01 test CCD, payer fee 0'}, {})
    saveSetting('standing_invoice', {id: fresh.invoice.id})
    return store.invoice(fresh.invoice.id)
  }

  const api = {
    async setHalt({halted, reason} = {}) {
      if (typeof halted !== 'boolean') throw new HttpError(400, 'invalid_input', 'Expected {halted: true|false, reason?}')
      const note = reason ? String(reason).slice(0, 200) : null
      store.sql.all('INSERT INTO settings(k,v,updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated=excluded.updated', 'halt', JSON.stringify({halted, reason: note}), nowSeconds())
      const entry = await audit.append(halted ? 'agent.halted' : 'agent.resumed', {reason: note})
      return {...haltState(), audit: entry.seq}
    },

    async status() {
      let network = null, networkError = null
      try { network = await chain.network() } catch (e) { networkError = e.message }
      const head = await audit.head()
      const anchor = store.one("SELECT * FROM anchors WHERE status='finalized' ORDER BY id DESC LIMIT 1")
      return {
        service: 'DalloPay Trusted Payment Agent', network: TESTNET.name, caip2: TESTNET.caip2, node: network, nodeError: networkError,
        badge: DALLOPAY.badge, agentId: DALLOPAY.agentId, merchant: DALLOPAY.merchantAccount, halt: haltState(),
        facilitator: sponsor ? {feePayer: sponsor.address} : null, demoPayer: payer?.address ?? null,
        settlementKeys: {base: settlementKeys.base ?? null, solana: settlementKeys.solana ?? null},
        attestation: keys ? {mldsa65KeyId: keys.pq.id, ed25519: toHex(keys.ed.publicKey), keys: publicUrl + '/.well-known/attestation-keys.json', onChainAnchor: keyAnchor()} : null,
        settlementTreasury: keys ? {solanaDevnet: keys.solana.address, baseSepolia: {account: baseSettlement.treasuryAccount, owner: keys.base.address, token: baseSettlement.token}} : null,
        registries: {cis8004: TESTNET.cis8004.text, cis8: TESTNET.cis8.text, mcp: TESTNET.registryMcp, indexer: TESTNET.indexer},
        replayLedger: {proofs: store.proofCount(), demo: publicUrl + '/api/demo/replay'},
        openapi: publicUrl + '/openapi.json', guard: {version: GUARD_VERSION, check: publicUrl + '/api/guard/check', cli: 'npx github:Xx1132/dallopay-concordium-agent check <url>'},
        merkleProof: publicUrl + '/api/audit/merkle-proof?id={audit seq | invoice | settlement | tx}',
        audit: head, auditExport: publicUrl + '/api/audit/export', lastAnchor: anchor && {txHash: anchor.tx_hash, auditSeq: Number(anchor.audit_seq), explorer: txUrl(anchor.tx_hash)},
        endpoints: {mcp: publicUrl + '/mcp', agentCard: publicUrl + '/.well-known/agent-card.json', x402: publicUrl + '/x402/invoices/{id}', facilitator: publicUrl + '/facilitator'}
      }
    },

    async verifyMerchant(badge) {
      const record = await resolve(badge)
      const crossChain = badge === DALLOPAY.badge ? await crossChainFor(record) : []
      return {...record, crossChain}
    },

    async crossChain({chain: kind, publicKey, badge = DALLOPAY.badge}) {
      const record = await resolve(badge)
      return reg.verifyCrossChainLink(record, kind, publicKey)
    },

    async createInvoice({badge = DALLOPAY.badge, amount, asset = 'CCD', description, payTo, zkSession, requireBuyerBadge = false}, {ip} = {}) {
      assertRunning()
      if (ip && store.hit('inv:' + ip, 3600) > 30) throw new HttpError(429, 'rate_limited', 'Too many invoices from this address; try again later')
      asset = String(asset || 'CCD')
      let units, decimals
      if (asset.toUpperCase() === 'CCD') { asset = 'CCD'; units = parseCcd(String(amount)); decimals = 6 }
      else {
        const info = await plt.info(asset)
        if (info.paused) throw new HttpError(400, 'token_paused', `PLT ${asset} is paused on chain`)
        decimals = info.decimals
        if (!/^[1-9]\d{0,30}$/.test(String(amount))) throw new HttpError(400, 'invalid_amount', 'PLT amounts are integers in the smallest token unit')
        units = BigInt(amount)
      }
      const record = await resolve(badge)
      const target = payTo ? AccountAddress.toBase58(AccountAddress.fromBase58(payTo)) : (record.agentWallet ?? record.owner)
      const highValue = asset === 'CCD' && units >= LIMITS.highValueMicroCcd
      // A verified Concordium ID session can be attached to any invoice (required at or above the high-value line),
      // and to one invoice only.
      const zkOk = zkSession ? store.one("SELECT 1 AS ok FROM zk_sessions WHERE id=? AND status='VERIFIED' AND expires>?", zkSession, nowSeconds()) : null
      if (zkOk && store.one('SELECT id FROM invoices WHERE zk_session=?', zkSession)) throw new HttpError(409, 'zk_session_used', 'This Concordium ID proof is already attached to another invoice')
      const verdict = preflight({badgeRecord: record, payTo: target, phase: 'create', highValue, zkVerified: !!zkOk})
      if (!verdict.ok) {
        const entry = await audit.append('guard.blocked', {phase: 'create', badge, payTo: target, amount: units.toString(), asset, code: verdict.code, failed: verdict.checks.filter(c => !c.pass).map(c => c.id)})
        throw new HttpError(verdict.status, verdict.code, verdict.reason, {checks: verdict.checks, audit: entry.seq})
      }
      const now = nowSeconds()
      const inv = store.insertInvoice({id: 'DP-' + crypto.randomUUID(), badge, tokenId: record.tokenId, payTo: target, amount: units.toString(), asset, decimals,
        description: description ? String(description).slice(0, 140) : null, created: now, expires: now + LIMITS.invoiceTtlSeconds, zkSession: zkOk ? zkSession : null, buyerBadgeRequired: requireBuyerBadge === true})
      const entry = await audit.append('invoice.created', {invoice: inv.id, badge, payTo: target, amount: inv.amount, asset, expires: inv.expires, highValue, zkSession: inv.zkSession})
      return {invoice: publicInvoice(inv), guard: verdict, audit: entry.seq}
    },

    getInvoice(id) {
      const inv = store.invoice(id)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      return publicInvoice(inv)
    },
    /**
     * Payment from any Concordium account: a CCD transfer with the invoice id as memo, sent from the
     * payer's own wallet (the payer pays its own fee). Given a transaction hash, or found in the payee's
     * latest finalized transactions, it is accepted only if the node reports a finalized, successful
     * transfer of exactly the invoice amount to payTo carrying this invoice's memo, not used before.
     */
    async directPayment(id, {txHash} = {}, {ip} = {}) {
      const inv = store.invoice(id)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      if (inv.status === 'PAID') return {status: 'PAID', receipt: publicInvoice(inv)}
      if (inv.asset !== 'CCD') throw new HttpError(400, 'direct_ccd_only', 'Direct wallet payments are for CCD invoices; PLT invoices are paid over x402')
      if (ip && store.hit('direct:' + ip, 3600) > 240) throw new HttpError(429, 'rate_limited', 'Too many checks; try again later')
      let hash = txHash ? String(txHash).toLowerCase() : null
      if (hash && !/^[0-9a-f]{64}$/.test(hash)) throw new HttpError(400, 'invalid_tx_hash', 'Expected a 64-character transaction hash')
      if (!hash) {
        const list = await chain.accountTransactions(inv.payTo)
        const found = (list?.transactions ?? []).find(t => t.details?.type === 'transferWithMemo' && t.details.transferDestination === inv.payTo && memoMatches(t.details.memo, inv.id))
        if (!found) return {status: 'WAITING', invoice: id, payTo: inv.payTo, amountCcd: formatCcd(inv.amount), memoText: inv.id}
        hash = found.transactionHash
      }
      const r = await acceptTransfer(inv, hash, {method: 'direct-transfer-with-memo'})
      if (!r.ok) {
        if (r.error === 'payment_replayed') throw new HttpError(409, 'tx_already_used', 'This transaction already settled an invoice', {paymentError: r.error, ...r.details})
        if (r.status !== 402) throw new HttpError(r.status, r.error, r.message)
        throw new HttpError(409, 'direct_payment_mismatch', 'The transaction does not pay this invoice', {paymentError: r.error, paymentMessage: r.message, ...r.details})
      }
      return {status: 'PAID', method: 'direct-transfer-with-memo', receipt: r.receipt, checks: r.checks}
    },

    listInvoices: () => store.recentInvoices(25).map(i => publicInvoice(i)),

    /** The resource-server half of x402. Returns a Response. */
    async x402(id, paymentHeader, resourceUrl, {ip} = {}) {
      resourceUrl ||= `${publicUrl}/x402/invoices/${id}`
      const inv = store.invoice(id)
      if (!inv) return json({error: 'unknown_invoice'}, 404)
      if (inv.status === 'PAID') {
        return json({status: 'PAID', receipt: publicInvoice(inv)}, 200, {'PAYMENT-RESPONSE': x402h.encodePaymentResponseHeader({success: true, transaction: inv.txHash, network: TESTNET.caip2, payer: inv.payer})})
      }
      if (!facilitator) return json({error: 'facilitator_unavailable', message: 'No sponsor key configured on this deployment'}, 503)
      const halt = haltState()
      if (halt.halted) {
        await audit.append('payment.refused_halted', {invoice: id})
        return json({error: 'agent_halted', message: 'The operator has halted this agent; nothing was signed or submitted', halt}, 503)
      }
      const record = await resolve(inv.badge)
      const verdict = preflight({badgeRecord: record, invoice: inv, payTo: inv.payTo, phase: paymentHeader ? 'settle' : 'challenge',
        highValue: inv.asset === 'CCD' && BigInt(inv.amount) >= LIMITS.highValueMicroCcd, zkVerified: !!inv.zkSession})
      if (!verdict.ok) {
        const entry = await audit.append('guard.blocked', {phase: paymentHeader ? 'settle' : 'challenge', invoice: id, code: verdict.code, failed: verdict.checks.filter(c => !c.pass).map(c => c.id)})
        return json({error: verdict.code, message: verdict.reason, checks: verdict.checks, audit: entry.seq}, verdict.status)
      }
      const required = paymentRequired(inv, facilitator.feePayer, resourceUrl, undefined, {routeTemplate: new URL(resourceUrl).pathname === '/x402/pay' ? '/x402/pay' : '/x402/invoices/:id'})
      if (!paymentHeader) {
        return json({...required, guard: verdict.checks}, 402, {'PAYMENT-REQUIRED': x402h.encodePaymentRequiredHeader(required)})
      }
      let payload
      try { payload = x402h.decodePaymentSignatureHeader(paymentHeader) } catch (e) { return json({error: 'invalid_payment_signature_header', message: e.message}, 400) }
      const requirements = required.accepts[0]
      const refuse = r => json({...required, error: r.error, message: r.message ?? null, transaction: r.transaction ?? null, ...(r.details ?? {})}, r.status,
        r.status === 402 ? {'PAYMENT-REQUIRED': x402h.encodePaymentRequiredHeader({...required, error: r.error})} : {})
      // Proof by transaction hash: the payer already sent the transfer itself (memo = invoice id).
      if (payload.payload && typeof payload.payload === 'object' && 'transactionHash' in payload.payload) {
        const hash = String(payload.payload.transactionHash ?? '').toLowerCase()
        if (!/^[0-9a-f]{64}$/.test(hash)) return refuse({status: 402, error: 'payment_proof_malformed', message: PAYMENT_ERRORS.payment_proof_malformed})
        if (ip && store.hit('proof:' + ip, 3600) > 240) return json({error: 'rate_limited', message: 'Too many payment proofs from this address; try again later'}, 429)
        const r = await acceptTransfer(inv, hash, {method: 'x402-transaction-proof', claimedPayer: payload.payload.payer ? String(payload.payload.payer) : null})
        if (!r.ok) return refuse({...r, transaction: hash})
        return json({status: 'PAID', method: 'x402-transaction-proof', receipt: r.receipt, checks: r.checks}, 200,
          {'PAYMENT-RESPONSE': x402h.encodePaymentResponseHeader({success: true, transaction: hash, network: TESTNET.caip2, payer: r.receipt.payer})})
      }
      // A signed payment that already settled an invoice is refused here, whatever terms it now claims.
      const facts = signedPaymentFacts(payload)
      const spent = facts ? store.proof(nonceKey(facts.sender, facts.nonce)) : null
      if (spent && spent.invoice !== inv.id) return refuse(await replayBlocked(inv, {method: 'x402-sponsored', presented: nonceKey(facts.sender, facts.nonce), held: spent}))
      if (!sameRequirements(payload.accepted, requirements)) {
        await audit.append('payment.rejected', {invoice: id, reason: 'requirements_mismatch'})
        return json({...required, error: 'requirements_mismatch'}, 402, {'PAYMENT-REQUIRED': x402h.encodePaymentRequiredHeader({...required, error: 'requirements_mismatch'})})
      }
      const result = await api.facilitate(inv, payload, requirements)
      if (!result.ok) return refuse(result)
      const response = {success: true, transaction: result.receipt.txHash, network: TESTNET.caip2, payer: result.receipt.payer}
      return json({status: 'PAID', receipt: result.receipt, settlement: result.settlement}, 200, {'PAYMENT-RESPONSE': x402h.encodePaymentResponseHeader(response)})
    },

    /** Facilitator verify + settle for one of our invoices, with an independent on-chain cross-check. */
    async facilitate(inv, payload, requirements) {
      // Before the facilitator rules and before any sponsor signature: the replay ledger, then recipient,
      // asset and the exact BigInt amount, all read from the signed transaction itself.
      const facts = signedPaymentFacts(payload)
      const proofKey = facts ? nonceKey(facts.sender, facts.nonce) : null
      if (facts) {
        const spent = store.proof(proofKey)
        if (spent && spent.invoice !== inv.id) return replayBlocked(inv, {method: 'x402-sponsored', presented: proofKey, held: spent})
        const strict = checkSignedPayment(inv, facts)
        if (!strict.ok) {
          const entry = await audit.append('payment.rejected', {invoice: inv.id, reason: strict.code, payer: facts.sender, failed: strict.checks.filter(c => !c.pass).map(c => c.id)})
          return {ok: false, status: 402, error: strict.code, message: strict.message, details: {checks: strict.checks, audit: entry.seq}}
        }
      }
      const verification = await facilitator.verify(payload, requirements)
      // Nothing is submitted on a refusal: give the payer's nonce back so its next payment is not skipped ahead.
      const release = () => { if (verification?.payer) chain.releaseNonce?.(verification.payer) }
      if (!verification.isValid) {
        release()
        await audit.append('payment.rejected', {invoice: inv.id, reason: verification.invalidReason, payer: verification.payer || null})
        return {ok: false, status: 402, error: verification.invalidReason}
      }
      // Agent-to-agent: the seller checks the buyer's CIS-8004 badge too, before anything is submitted.
      const buyer = await registry.accountBadge(verification.payer, {resolve, owned: reg.agentsOwnedBy ?? (async () => [])})
      if (inv.buyerBadgeRequired && !buyer.verified) {
        release()
        await audit.append('guard.blocked', {phase: 'settle', invoice: inv.id, code: 'guard_buyer_badge', payer: verification.payer, reason: buyer.reason})
        return {ok: false, status: 403, error: 'guard_buyer_badge', message: 'This invoice accepts payment only from an agent with a verified CIS-8004 badge: ' + buyer.reason}
      }
      await audit.append('payment.verified', {invoice: inv.id, payer: verification.payer, sponsor: facilitator.feePayer, buyerBadge: buyer.badge ?? null, buyerVerified: buyer.verified})
      if (!store.lockInvoice(inv.id)) { release(); return {ok: false, status: 409, error: 'invoice_not_open'} }
      // Claim the signed transaction for this invoice (atomic with the lock: no await in between).
      const heldProof = proofKey ? store.claimProofs([proofKey], {invoice: inv.id, method: 'x402-sponsored', payer: verification.payer}) : null
      if (heldProof) { store.unlockInvoice(inv.id); release(); return replayBlocked(inv, {method: 'x402-sponsored', presented: proofKey, held: heldProof}) }
      const recordTx = hash => {
        store.claimProofs([txKey(hash)], {invoice: inv.id, method: 'x402-sponsored', txHash: hash, payer: verification.payer})
        if (proofKey) store.sql.all('UPDATE payment_proofs SET tx_hash=? WHERE k=? AND invoice=?', hash, proofKey, inv.id)
      }
      const settlement = await facilitator.settle(payload, requirements)
      if (settlement.transaction) recordTx(settlement.transaction)
      if (!settlement.success) {
        if (settlement.transaction) {
          await audit.append('payment.pending_review', {invoice: inv.id, tx: settlement.transaction, reason: settlement.errorReason})
          return {ok: false, status: 502, error: settlement.errorReason, transaction: settlement.transaction}
        }
        store.unlockInvoice(inv.id)
        if (proofKey) store.releaseProofs([proofKey], inv.id)   // nothing was submitted: the signature is not spent
        release()
        await audit.append('payment.failed', {invoice: inv.id, reason: settlement.errorReason})
        return {ok: false, status: 402, error: settlement.errorReason}
      }
      // Independent cross-check through the wallet-proxy, not the path that submitted it.
      const s = await chain.status(settlement.transaction)
      const isCcd = inv.asset === 'CCD'
      // For a PLT the wallet-proxy reports no recipient or amount: read the node's TokenTransfer event.
      const token = isCcd ? null : await pltTransferFromNode(chain, settlement.transaction)
      const consistent = s.status === 'finalized' && s.outcome === 'success' && s.sender === settlement.payer &&
        (isCcd ? (s.to === inv.payTo && String(s.amount) === inv.amount)
          : (!!token && token.recipient === inv.payTo && String(token.amount) === inv.amount && token.asset === inv.asset))
      if (!consistent) {
        await audit.append('payment.pending_review', {invoice: inv.id, tx: settlement.transaction, reason: 'cross_check_mismatch'})
        return {ok: false, status: 502, error: 'cross_check_mismatch', transaction: settlement.transaction}
      }
      const block = s.blockHashes?.[0] ?? null
      store.finishInvoice(inv.id, {payer: settlement.payer, txHash: settlement.transaction, block, settled: nowSeconds()})
      const entry = await audit.append('payment.settled', {invoice: inv.id, tx: settlement.transaction, block, payer: settlement.payer, payTo: inv.payTo,
        amount: inv.amount, asset: inv.asset, sponsor: facilitator.feePayer, sponsorFeeMicroCcd: s.sponsor?.cost ?? null, payerFeeMicroCcd: '0'})
      attest('receipt:' + inv.id, receiptStatement(store.invoice(inv.id)))
      background(anchorNow('payment.settled').catch(() => {}))
      return {ok: true, receipt: {...publicInvoice(store.invoice(inv.id)), buyerAgent: buyer, sponsor: facilitator.feePayer, sponsorFeeMicroCcd: s.sponsor?.cost ?? null, payerFeeMicroCcd: '0', audit: entry.seq},
        settlement: {...settlement, crossCheck: {source: TESTNET.walletProxy, status: s.status, outcome: s.outcome, to: s.to ?? null, amount: s.amount ?? null, sponsor: s.sponsor ?? null}}}
    },

    /** Demo-only payer agent: signs as sender for an invoice of this service, within strict limits. */
    async demoPayerSign(invoiceId, {ip} = {}) {
      if (!payer || !facilitator) throw new HttpError(503, 'demo_payer_disabled', 'Demo payer is not configured on this deployment')
      assertRunning()
      const inv = store.invoice(invoiceId)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      const pltMax = LIMITS.demoPlt[inv.asset]
      const withinLimit = inv.asset === 'CCD' ? BigInt(inv.amount) <= LIMITS.demoMaxMicroCcd : (pltMax != null && BigInt(inv.amount) <= pltMax)
      if (!withinLimit) throw new HttpError(400, 'demo_limit', `The demo payer pays CCD invoices up to ${formatCcd(LIMITS.demoMaxMicroCcd)} CCD and ${Object.entries(LIMITS.demoPlt).map(([t, n]) => `${t} up to ${n} units`).join(', ')}`)
      if (inv.payTo === payer.address) throw new HttpError(400, 'self_payment', 'Demo payer cannot pay itself')
      if (ip && store.hit('pay-ip:' + ip, 3600) > LIMITS.demoPaymentsPerIpPerHour) throw new HttpError(429, 'rate_limited', 'Demo payment limit reached for your address; try again within an hour')
      if (store.hit('pay-day', 86400) > LIMITS.demoPaymentsPerDay) throw new HttpError(429, 'rate_limited', 'Daily demo payment budget reached')
      const requirements = requirementsFor(inv, facilitator.feePayer)
      const payload = await createPaymentPayload(requirements, {chain, sender: payer.address, signer: payer.signer, tokenDecimals: async id => (await plt.info(id)).decimals,
        resource: {url: `${publicUrl}/x402/invoices/${inv.id}`, mimeType: 'application/json'}})
      return {paymentSignature: x402h.encodePaymentSignatureHeader(payload), payload, sender: payer.address, sponsor: facilitator.feePayer}
    },

    async revokedBadge() {
      const r = await reg.indexer('/agents?status=Revoked&limit=1')
      const agent = r?.agents?.[0]
      if (!agent) throw new HttpError(404, 'none', 'No revoked agent found on testnet')
      return {badge: agent.token_address ?? reg.badgeOf(agent.token_id), tokenId: agent.token_id, status: agent.status}
    },

    async auditLog({after = 0, limit = 200} = {}) {
      const entries = audit.entries(Number(after) || 0, Math.min(Number(limit) || 200, 1000))
      const verification = await audit.verify()
      const anchors = store.sql.all('SELECT * FROM anchors ORDER BY id DESC LIMIT 20').map(a => ({id: Number(a.id), auditSeq: Number(a.audit_seq), head: a.head, merkle: a.merkle,
        txHash: a.tx_hash, status: a.status, block: a.block, payloadHex: a.payload_hex, explorer: a.tx_hash ? txUrl(a.tx_hash) : null}))
      return {verification, head: await audit.head(), entries, anchors}
    },
    anchorNow: async ({ip} = {}) => {
      if (store.hit('anchor', 300) > 2) throw new HttpError(429, 'rate_limited', 'Anchoring is limited to twice per 5 minutes')
      return anchorNow('manual')
    },

    /** Check an anchor three ways: on-chain bytes, decoded head/root, and a recomputation from the log. */
    async verifyAnchor(txHash) {
      if (!/^[0-9a-f]{64}$/i.test(txHash)) throw new HttpError(400, 'invalid_hash', 'Expected a transaction hash')
      const row = store.one('SELECT * FROM anchors WHERE tx_hash=?', txHash.toLowerCase())
      const status = await chain.status(txHash)
      const onChainHex = status.registeredData
      if (!onChainHex) return {txHash, onChain: false, status: status.status}
      let decoded
      try { decoded = decodeAuditAnchor(onChainHex) } catch (e) {
        return {txHash, onChain: true, matches: false, error: 'not a DalloPay audit anchor: ' + e.message, postQuantum: {registerDataMatches: false, mldsa65: false, ed25519: false, verified: false}}
      }
      const prefix = audit.entries(0, decoded.seq)
      const recomputed = await audit.verify(prefix)
      const matches = recomputed.valid && recomputed.head === decoded.head && recomputed.merkle === decoded.merkle && prefix.length === decoded.seq
      // Post-quantum attestation of exactly these RegisterData bytes (signed when anchored, or on first
      // verification for anchors made before attestations existed: signedAt says which).
      const statement = anchorStatement({seq: decoded.seq, head: decoded.head, merkle: decoded.merkle, payloadHex: String(onChainHex).toLowerCase()})
      const attestation = matches ? attest('anchor-seq:' + decoded.seq, statement) : null
      const pq = checkAttestation(attestation)
      const registerDataMatches = !!attestation && attestation.statement.registerDataHex === String(onChainHex).toLowerCase()
      return {
        txHash, explorer: txUrl(txHash), finalized: status.status === 'finalized', sender: status.sender, block: status.blockHashes?.[0],
        anchored: decoded, recomputed: {head: recomputed.head, merkle: recomputed.merkle, entries: prefix.length, chainValid: recomputed.valid},
        matches,
        registerDataSha256: await sha256Hex(fromHex(String(onChainHex))),
        postQuantum: {registerDataMatches, ...pq, verified: pq.verified && registerDataMatches, alg: 'ML-DSA-65 (FIPS 204) + Ed25519', keyId: keys?.pq.id ?? null, keys: publicUrl + '/.well-known/attestation-keys.json'},
        attestation,
        storedRow: row ? {auditSeq: Number(row.audit_seq), payloadHex: row.payload_hex} : null
      }
    },

    async tx(hash) {
      if (!/^[0-9a-f]{64}$/i.test(hash)) throw new HttpError(400, 'invalid_hash', 'Expected a transaction hash')
      return {...(await chain.status(hash)), explorer: txUrl(hash)}
    },

    plts: () => plt.list(),
    plt: id => plt.info(id),

    // ---- Concordium ID / Verify & Access -------------------------------------------------------
    async zkRequest({purpose = 'merchant-settlement'}, {ip} = {}) {
      if (!zk) throw new HttpError(503, 'zk_unavailable', 'Verify & Access module not loaded')
      if (!sponsor) throw new HttpError(503, 'zk_unavailable', 'No verifier account configured to anchor requests')
      if (ip && store.hit('zk:' + ip, 3600) > 12) throw new HttpError(429, 'rate_limited', 'Too many verification requests')
      const draft = zk.buildRequestDraft({purpose, resource: publicUrl})
      const {txHash} = await registerData({chain, sender: sponsor.address, signer: sponsor.signer, data: draft.anchor})
      const fin = await chain.waitFinal(txHash, 90000)
      const request = zk.finishRequest(draft, txHash)
      const now = nowSeconds()
      store.sql.all('INSERT INTO zk_sessions(id,purpose,request,request_anchor_tx,created,expires,status) VALUES (?,?,?,?,?,?,?)',
        draft.sessionId, purpose, JSON.stringify(request.toJSON()), txHash, now, now + 1800, 'PENDING')
      await audit.append('zk.requested', {session: draft.sessionId, purpose, requestAnchorTx: txHash, anchorHash: draft.anchorHash, statements: ['dob range: age >= 18']})
      return {sessionId: draft.sessionId, purpose, request: request.toJSON(), requestAnchorTx: txHash, block: fin.block, explorer: txUrl(txHash)}
    },
    async zkVerify({sessionId, presentation}) {
      if (!zk) throw new HttpError(503, 'zk_unavailable', 'Verify & Access module not loaded')
      const row = store.one('SELECT * FROM zk_sessions WHERE id=?', sessionId)
      if (!row) throw new HttpError(404, 'unknown_session', 'Unknown verification session')
      if (row.status !== 'PENDING' || Number(row.expires) < nowSeconds()) throw new HttpError(409, 'session_closed', 'Session is not pending')
      const result = await zk.verifyPresentation({requestJson: JSON.parse(row.request), presentationJson: presentation, sessionId, grpc: chain.grpc()})
      if (!result.verified) {
        store.sql.all("UPDATE zk_sessions SET status='FAILED', result=? WHERE id=?", result.reason, sessionId)
        await audit.append('zk.failed', {session: sessionId, reason: result.reason})
        throw new HttpError(403, 'zk_proof_invalid', result.reason)
      }
      const {txHash} = await registerData({chain, sender: sponsor.address, signer: sponsor.signer, data: result.anchor})
      store.sql.all("UPDATE zk_sessions SET status='VERIFIED', result=?, audit_anchor_tx=? WHERE id=?", result.anchorHash, txHash, sessionId)
      await audit.append('zk.verified', {session: sessionId, purpose: row.purpose, auditRecordHash: result.anchorHash, auditAnchorTx: txHash, personalData: 'none stored'})
      return {sessionId, verified: true, auditRecordHash: result.anchorHash, auditAnchorTx: txHash, explorer: txUrl(txHash)}
    },
    async zkDemoHolder({sessionId}, {ip} = {}) {
      if (!zk?.demoPresentation) throw new HttpError(503, 'zk_unavailable', 'Verify & Access module not loaded')
      const stored = store.one("SELECT v FROM settings WHERE k='zk_demo_holder'")
      if (!stored) throw new HttpError(503, 'demo_holder_unavailable', 'No demo identity configured on this deployment')
      if (ip && store.hit('zk-demo:' + ip, 3600) > 12) throw new HttpError(429, 'rate_limited', 'Too many demo proofs; try again later')
      const row = store.one('SELECT * FROM zk_sessions WHERE id=?', sessionId)
      if (!row) throw new HttpError(404, 'unknown_session', 'Unknown verification session')
      if (row.status !== 'PENDING' || Number(row.expires) < nowSeconds()) throw new HttpError(409, 'session_closed', 'Session is not pending')
      const presentation = await zk.demoPresentation({requestJson: JSON.parse(row.request), input: JSON.parse(stored.v), grpc: chain.grpc()})
      await audit.append('zk.demo_holder_presented', {session: sessionId, holder: 'testnet Test IDP demo identity'})
      return {sessionId, holder: 'DalloPay testnet demo identity (Test IDP)', presentation}
    },
    setDemoHolder(input) {
      if (input?.type !== 'identity' || !input.idObject || !input.idObjectUseData || !input.ipInfo) throw new HttpError(400, 'invalid_input', 'Expected an identity commitment input')
      store.sql.all('INSERT INTO settings(k,v,updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated=excluded.updated', 'zk_demo_holder', JSON.stringify(input), nowSeconds())
      return {ok: true, identityProvider: input.ipInfo.ipIdentity}
    },
    zkSession(id) {
      const row = store.one('SELECT id,purpose,request_anchor_tx,created,expires,status,result,audit_anchor_tx FROM zk_sessions WHERE id=?', id)
      if (!row) throw new HttpError(404, 'unknown_session', 'Unknown verification session')
      return {...row, requestExplorer: row.request_anchor_tx && txUrl(row.request_anchor_tx), auditExplorer: row.audit_anchor_tx && txUrl(row.audit_anchor_tx)}
    },
    agentCard: () => agentCard(publicUrl),

    // ---- Post-quantum receipts -----------------------------------------------------------------
    /** A payment receipt with its ML-DSA-65 attestation, re-checked against the chain and the anchored audit log. */
    async receipt(invoiceId) {
      const inv = store.invoice(invoiceId)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      if (inv.status !== 'PAID') throw new HttpError(409, 'not_paid', 'The invoice is not paid yet')
      const statement = receiptStatement(inv)
      const attestation = attest('receipt:' + inv.id, statement)
      const s = await chain.status(inv.txHash)
      const token = inv.asset === 'CCD' ? null : await pltTransferFromNode(chain, inv.txHash)
      const onChain = {finalized: s.status === 'finalized', success: s.outcome === 'success',
        recipientMatches: inv.asset === 'CCD' ? s.to === inv.payTo : token?.recipient === inv.payTo,
        amountMatches: inv.asset === 'CCD' ? String(s.amount) === inv.amount : String(token?.amount) === inv.amount, explorer: txUrl(inv.txHash)}
      const entry = store.one("SELECT seq, hash FROM audit WHERE type='payment.settled' AND json_extract(data, '$.invoice')=? ORDER BY seq LIMIT 1", inv.id)
      const anchorRow = entry ? store.one("SELECT tx_hash FROM anchors WHERE status='finalized' AND audit_seq>=? ORDER BY audit_seq LIMIT 1", Number(entry.seq)) : null
      const anchor = anchorRow ? await api.verifyAnchor(anchorRow.tx_hash) : null
      const pq = checkAttestation(attestation)
      return {
        receipt: statement, attestation,
        verification: {
          onChain: {...onChain, matches: onChain.finalized && onChain.success && onChain.recipientMatches && onChain.amountMatches},
          auditEntry: entry ? {seq: Number(entry.seq), hash: entry.hash} : null,
          registerData: anchor ? {anchorTx: anchor.txHash, explorer: anchor.explorer, coversSeq: anchor.anchored.seq, matches: anchor.matches && anchor.anchored.seq >= Number(entry.seq), anchorPostQuantum: anchor.postQuantum.verified}
            : {matches: false, pending: true, note: 'not anchored yet: anchoring follows each settlement within a minute'},
          postQuantum: {...pq, alg: 'ML-DSA-65 (FIPS 204) + Ed25519', keyId: keys?.pq.id ?? null}
        }
      }
    },
    attestationKeys: () => {
      if (!keys) throw new HttpError(503, 'attestation_disabled', 'No attestation seed configured on this deployment')
      return publicAttestationKeys(keys, keyAnchor())
    },
    verifyAttestation: att => checkAttestation(att),
    /** Pin the attestation public keys on chain (RegisterData), once. */
    async anchorAttestationKeys() {
      if (!keys || !sponsor) throw new HttpError(503, 'attestation_disabled', 'No attestation seed or signing account on this deployment')
      const existing = keyAnchor()
      if (existing) return {...existing, reused: true}
      const data = keyAnchorBytes(keys)
      const {txHash} = await registerData({chain, sender: sponsor.address, signer: sponsor.signer, data})
      const fin = await chain.waitFinal(txHash, 90000)
      const value = {txHash, block: fin.block, explorer: txUrl(txHash), bytesUtf8: new TextDecoder().decode(data)}
      store.sql.all('INSERT INTO settings(k,v,updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated=excluded.updated', 'pq_key_anchor', JSON.stringify(value), nowSeconds())
      await audit.append('attestation.key_anchored', {tx: txHash, mldsa65KeyId: keys.pq.id, ed25519: toHex(keys.ed.publicKey)})
      return value
    },
    /** Re-read the key anchor from the chain and compare it with the keys served now. */
    async verifyKeyAnchor() {
      const a = keyAnchor()
      if (!a || !keys) return {anchored: false}
      const s = await chain.status(a.txHash)
      const onChain = s.registeredData ? new TextDecoder().decode(fromHex(s.registeredData)) : null
      const expected = new TextDecoder().decode(keyAnchorBytes(keys))
      return {anchored: true, txHash: a.txHash, explorer: a.explorer, finalized: s.status === 'finalized', onChain, matchesServedKeys: onChain === expected, prefix: KEY_ANCHOR_PREFIX}
    },

    // ---- Cross-chain identity-gated settlement ---------------------------------------------------
    settlementGates: id => needSettlement().gates(id),
    async settle({invoiceId, chains, solanaBlockhash} = {}, {ip} = {}) {
      assertRunning()
      return needSettlement().settle(invoiceId, {chains: Array.isArray(chains) ? chains.filter(c => c === 'solana' || c === 'base') : undefined, ip, solanaBlockhash})
    },
    getSettlement: id => needSettlement().get(id),
    listSettlements: () => needSettlement().list(),
    verifySettlement: id => needSettlement().verify(id, checkAttestation),
    confirmSettlement: id => needSettlement().confirm(id),

    // ---- Kill switch on the badge ------------------------------------------------------------------
    // A test seller ("canary") with its own CIS-8004 badge is paid and settled while Active; then its
    // owner revokes the badge on chain. Nothing below is simulated: the state is read from the registry
    // on every call, and each "blocked" line is this agent refusing the real call.
    async setKillSwitch(patch = {}) {
      const cur = killConfig() ?? {}
      const fresh = patch.badge !== undefined && String(patch.badge) !== cur.badge
      const next = fresh ? {} : {...cur}
      if (patch.badge !== undefined) {
        const rec = await resolve(String(patch.badge))
        Object.assign(next, {badge: rec.badge, agentId: rec.tokenId, owner: rec.owner})
      }
      if (!next.badge) throw new HttpError(400, 'invalid_input', 'Expected {badge, registerTx?, settledInvoice?, pendingInvoice?, openInvoice?, revokeTx?}')
      for (const f of ['settledInvoice', 'pendingInvoice', 'openInvoice']) {
        if (patch[f] === undefined) continue
        if (patch[f] === null) { delete next[f]; continue }
        const inv = store.invoice(String(patch[f]))
        if (!inv || inv.badge !== next.badge) throw new HttpError(400, 'invalid_input', f + ' is not an invoice of the canary badge')
        next[f] = inv.id
      }
      for (const f of ['registerTx', 'revokeTx']) {
        if (patch[f] === undefined) continue
        const hash = String(patch[f]).toLowerCase()
        if (!/^[0-9a-f]{64}$/.test(hash)) throw new HttpError(400, 'invalid_hash', f + ' must be a transaction hash')
        const s = await chain.status(hash)
        if (s.status !== 'finalized' || s.outcome !== 'success' || s.sender !== next.owner) throw new HttpError(400, 'invalid_input', f + ' is not a finalized, successful transaction sent by the canary owner')
        next[f] = hash
      }
      saveSetting('kill_switch', next)
      if (fresh) store.sql.all("DELETE FROM settings WHERE k='kill_switch_last'")
      const entry = await audit.append('killswitch.configured', {badge: next.badge, agentId: next.agentId, fields: Object.keys(patch)})
      return {...next, audit: entry.seq}
    },

    async killSwitch({gates = true, record = null, checks = null} = {}) {
      const k = killConfig()
      if (!k) return {configured: false}
      const rec = record ?? await resolve(k.badge)
      const invoiceOf = id => { const inv = id ? store.invoice(id) : null; return inv ? {...publicInvoice(inv), explorer: inv.txHash ? txUrl(inv.txHash) : null} : null }
      const row = k.settledInvoice ? store.one('SELECT id FROM settlements WHERE invoice=?', k.settledInvoice) : null
      const settled = row && settlement ? settlement.get(row.id) : null
      const pendingChecks = checks ?? (gates && k.pendingInvoice && settlement ? (await settlement.gates(k.pendingInvoice)).checks : null)
      const last = store.one("SELECT v FROM settings WHERE k='kill_switch_last'")
      return {
        configured: true, state: rec.status === 'Active' ? 'armed' : 'tripped', checkedAt: new Date().toISOString(),
        canary: {agentId: rec.tokenId, badge: rec.badge, owner: rec.owner, status: rec.status, verified: rec.verified, registeredAt: rec.registeredAt, revokedAt: rec.revokedAt ?? null,
          revocationReason: rec.revocationReason ?? null, card: rec.agentUri, registry: TESTNET.cis8004.text, source: rec.source,
          registerTx: k.registerTx ?? null, registerExplorer: k.registerTx ? txUrl(k.registerTx) : null, revokeTx: k.revokeTx ?? null, revokeExplorer: k.revokeTx ? txUrl(k.revokeTx) : null},
        before: {invoice: invoiceOf(k.settledInvoice), settlement: settled ? {id: settled.id, status: settled.status,
          destinations: (settled.receipt?.destinations ?? []).map(l => ({chain: l.chain, status: l.status, txHash: l.txHash ?? null, explorerUrl: l.explorerUrl ?? null, amount: l.amount ?? null, unit: l.unit ?? null, asset: l.asset ?? null}))} : null},
        pending: {invoice: invoiceOf(k.pendingInvoice), gates: pendingChecks},
        open: invoiceOf(k.openInvoice),
        lastRun: last ? JSON.parse(last.v) : null,
        tryIt: k.pendingInvoice ? `curl -s -X POST ${publicUrl}/api/settlements -H 'content-type: application/json' -d '{"invoiceId":"${k.pendingInvoice}"}'` : null
      }
    },

    /** Try the real calls against the canary. While its badge is Active nothing is attempted. */
    async runKillSwitch({ip} = {}) {
      const k = killConfig()
      if (!k) throw new HttpError(404, 'not_configured', 'No kill-switch canary is configured on this deployment')
      if (ip && store.hit('kill:' + ip, 3600) > 40) throw new HttpError(429, 'rate_limited', 'Too many kill-switch runs from this address; try again later')
      if (store.hit('kill-day', 86400) > 800) throw new HttpError(429, 'rate_limited', 'Daily kill-switch demo budget reached')
      const rec = await resolve(k.badge)
      if (rec.status === 'Active') return {...await api.killSwitch({record: rec}), attempted: false}
      const refused = async fn => {
        try { return {blocked: false, result: await fn()} }
        catch (e) { if (!(e instanceof HttpError)) throw e; return {blocked: true, status: e.status, code: e.code, message: e.message, audit: e.details?.audit ?? null, checks: e.details?.checks ?? null} }
      }
      const started = Date.now()
      // 1. A new invoice for the revoked seller.
      const invoice = await refused(async () => ({invoice: (await api.createInvoice({badge: k.badge, amount: '0.05', description: 'kill-switch demo: invoice after revocation'}, {})).invoice.id}))
      // 2. The x402 offer of an invoice issued while the badge was Active (only while that invoice is still open).
      let payment = null
      const open = k.openInvoice ? store.invoice(k.openInvoice) : null
      if (open && open.status === 'OPEN' && open.expires > nowSeconds()) {
        const res = await api.x402(open.id, null)
        const b = await res.json()
        payment = {invoice: open.id, blocked: res.status !== 402 && res.status !== 200, status: res.status, code: b.error ?? null, message: b.message ?? null, audit: b.audit ?? null}
      }
      // 3. Cross-chain settlement of a payment that was finalized on Concordium before the revocation.
      const settle = k.pendingInvoice && settlement ? await refused(async () => { const r = await settlement.settle(k.pendingInvoice, {budget: false}); return {settlement: r.id, status: r.status} }) : null
      const previous = store.one("SELECT v FROM settings WHERE k='kill_switch_last'")
      const run = {at: new Date().toISOString(), ms: Date.now() - started, invoice: {...invoice, checks: undefined},
        payment: payment ?? (previous ? JSON.parse(previous.v).payment : null) ?? null, paymentLive: !!payment,
        settlement: settle ? {...settle, checks: undefined, invoice: k.pendingInvoice,
          legs: ['Base Sepolia', 'Solana devnet'].map(c => ({chain: c, signed: !settle.blocked}))} : null,
        firstRefusalAt: (previous ? JSON.parse(previous.v).firstRefusalAt : null) ?? new Date().toISOString()}
      saveSetting('kill_switch_last', run)
      return {...await api.killSwitch({record: rec, checks: settle?.checks ?? null, gates: !settle?.checks}), attempted: true}
    },

    // ---- Replay attack demo ------------------------------------------------------------------------
    // Three real attempts against a fresh invoice, through the same x402 route a client uses:
    //  1. the transaction hash of a payment that already settled another invoice,
    //  2. a transfer the buyer agent signs for one unit less than the price,
    //  3. a transfer the buyer agent signs for the right amount to another account.
    // Nothing is sponsored or submitted in any of them, and the fresh invoice stays open.
    async replayDemo({ip} = {}) {
      assertRunning()
      if (ip && store.hit('replay:' + ip, 3600) > 30) throw new HttpError(429, 'rate_limited', 'Too many replay demos from this address; try again later')
      if (store.hit('replay-day', 86400) > 600) throw new HttpError(429, 'rate_limited', 'Daily replay demo budget reached')
      const row = store.one("SELECT id FROM invoices WHERE status='PAID' AND tx_hash IS NOT NULL AND badge=? ORDER BY (asset='CCD') DESC, settled DESC LIMIT 1", DALLOPAY.badge)
      if (!row) throw new HttpError(409, 'nothing_to_replay', 'No settled payment yet: run a payment first, then replay it')
      const started = Date.now()
      const paid = store.invoice(row.id)
      const sameTerms = paid.asset === 'CCD'
      const target = (await api.createInvoice({badge: DALLOPAY.badge, amount: sameTerms ? formatCcd(paid.amount) : '0.01', description: 'replay demo: a fresh invoice' + (sameTerms ? ' with the same terms' : '')}, {})).invoice
      const inv = store.invoice(target.id)
      const requirements = facilitator ? requirementsFor(inv, facilitator.feePayer) : null
      const resource = {url: target.x402Url, mimeType: 'application/json'}
      const attempt = async (attack, presented, payload) => {
        const res = await api.x402(inv.id, x402h.encodePaymentSignatureHeader(payload), target.x402Url)
        const b = await res.json()
        return {attack, presented, http: res.status, error: b.error ?? null, message: b.message ?? null, blocked: res.status === 402 && !!b.error, audit: b.audit ?? null,
          settledInvoice: b.settledInvoice ?? null, settledAt: b.settledAt ?? null, checks: b.checks ?? null, submitted: false}
      }
      const attempts = [await attempt('Replay: the transaction hash of an already settled payment, presented for a new invoice',
        {transactionHash: paid.txHash, explorer: txUrl(paid.txHash)}, {x402Version: 2, resource, accepted: requirements ?? undefined, payload: {transactionHash: paid.txHash}})]
      if (payer && facilitator) {
        // Signed by the buyer agent with its current nonce and never submitted, so no nonce is reserved.
        const sign = terms => createPaymentPayload({...requirements, ...terms}, {chain: {nextNonce: a => chain.nextNonce(a)}, sender: payer.address, signer: payer.signer, resource,
          tokenDecimals: async id => (await plt.info(id)).decimals}).then(p => ({...p, accepted: requirements}))
        const less = (BigInt(inv.amount) - 1n).toString()
        attempts.push(await attempt('Underpayment: the buyer signs one unit less than the price but claims the invoice terms',
          {signedAmount: less, invoiceAmount: inv.amount, unit: 'microCCD'}, await sign({amount: less})))
        attempts.push(await attempt('Wrong recipient: the buyer signs the right amount to another account but claims the invoice terms',
          {signedRecipient: facilitator.feePayer, invoicePayTo: inv.payTo}, await sign({payTo: facilitator.feePayer})))
      }
      return {
        ranAt: new Date().toISOString(), ms: Date.now() - started,
        original: {invoice: paid.id, txHash: paid.txHash, explorer: txUrl(paid.txHash), amountDisplay: publicInvoice(paid).amountDisplay, payer: paid.payer, settledAt: paid.settled ? iso(paid.settled) : null},
        target: {invoice: inv.id, amountDisplay: target.amountDisplay, payTo: inv.payTo, statusAfter: store.invoice(inv.id).status},
        attempts, allBlocked: attempts.every(a => a.blocked),
        ledger: {proofs: store.proofCount(), table: 'payment_proofs (Durable Object SQLite): one row per transaction hash and per signed sender nonce that settled an invoice'},
        note: 'Every attempt went through GET /x402/invoices/{id} with a PAYMENT-SIGNATURE header. Nothing was sponsored or submitted, and the fresh invoice is still open.'
      }
    },

    // ---- EU AI Act Art. 12 evidence bundle -------------------------------------------------------
    /**
     * Everything an auditor needs in one file: the whole hash-chained log, every finalized RegisterData
     * anchor with its explorer link and ML-DSA-65 + Ed25519 attestation, the public keys with their own
     * on-chain anchor, and a signed manifest over the exported entries. scripts/verify-audit.mjs checks
     * the file offline and against the chain.
     */
    async auditExport() {
      if (store.hit('audit-export', 60) > 30) throw new HttpError(429, 'rate_limited', 'Too many exports this minute; try again shortly')
      const entries = audit.entries()
      const verification = await audit.verify(entries)
      const head = await audit.head()
      const anchors = store.sql.all("SELECT * FROM anchors WHERE status='finalized' AND tx_hash IS NOT NULL ORDER BY audit_seq, id").map(a => {
        const seq = Number(a.audit_seq)
        const att = store.one('SELECT body, created FROM attestations WHERE subject=?', 'anchor-seq:' + seq)
        return {auditSeq: seq, head: a.head, merkle: a.merkle, registerDataHex: a.payload_hex, txHash: a.tx_hash, block: a.block, anchoredAt: iso(a.created), explorer: txUrl(a.tx_hash),
          attestation: att ? {...JSON.parse(att.body), signedAt: iso(att.created)} : null}
      })
      const latest = anchors.at(-1) ?? null
      let latestCheck = null
      if (latest) {
        // The latest anchor is re-derived from the exported entries and re-read from the chain now.
        const prefix = await audit.verify(entries.slice(0, latest.auditSeq))
        const recomputed = prefix.valid && prefix.head === latest.head && prefix.merkle === latest.merkle
        if (recomputed && !latest.attestation) latest.attestation = attest('anchor-seq:' + latest.auditSeq, anchorStatement({seq: latest.auditSeq, head: latest.head, merkle: latest.merkle, payloadHex: latest.registerDataHex}))
        latestCheck = {txHash: latest.txHash, recomputedFromEntries: recomputed, checkedAt: new Date().toISOString(), source: TESTNET.walletProxy}
        try {
          const s = await chain.status(latest.txHash)
          Object.assign(latestCheck, {finalized: s.status === 'finalized', sender: s.sender ?? null, registerDataMatches: String(s.registeredData ?? '').toLowerCase() === latest.registerDataHex.toLowerCase()})
        } catch (e) { latestCheck.error = 'chain read failed: ' + String(e.message).slice(0, 160) }
      }
      const manifest = {type: 'dallopay.audit-export.v1', agentId: DALLOPAY.agentId, badge: DALLOPAY.badge, network: TESTNET.caip2, entries: entries.length, firstSeq: entries[0]?.seq ?? 0, lastSeq: head.seq,
        head: head.head, merkle: head.merkle, entriesSha256: await sha256Hex(canonicalJson(entries)), anchors: anchors.length, latestAnchor: latest ? {auditSeq: latest.auditSeq, txHash: latest.txHash} : null}
      const signed = keys ? attest('audit-export:' + head.seq + ':' + (latest?.auditSeq ?? 0), manifest) : null
      return {
        type: 'dallopay.audit-evidence-bundle.v1', generatedAt: new Date().toISOString(),
        purpose: 'Record-keeping evidence for an AI agent that moves money, in the sense of EU AI Act (Regulation (EU) 2024/1689) Article 12: automatic, tamper-evident event logs that a third party can check without trusting the operator. Testnet data.',
        agent: {name: 'DalloPay Trusted Payment Agent', agentId: DALLOPAY.agentId, badge: DALLOPAY.badge, registry: 'CIS-8004 <' + TESTNET.cis8004.text + '>', network: 'Concordium ' + TESTNET.name, caip2: TESTNET.caip2,
          anchoringAccount: sponsor?.address ?? null, service: publicUrl},
        log: {hash: 'SHA-256', entryHash: 'SHA-256(canonical JSON of {seq, ts, type, data, prev}), keys sorted', chain: 'entry.prev is the hash of the entry before it; the first prev is 64 zeros',
          merkleRoot: 'pairwise SHA-256(0x01 || left || right) over the entry hashes, the last one repeated on an odd level', personalData: 'none: accounts, badges, hashes and verdicts only',
          genesis: GENESIS, count: entries.length, head: head.head, merkle: head.merkle, verification, entries},
        anchors: {how: 'RegisterData transaction sent by the agent account: CBOR map {t:"DPAUDIT", v:1, agent, seq, head, root}', count: anchors.length, coveredThroughSeq: latest?.auditSeq ?? 0,
          entriesAfterLatestAnchor: head.seq - (latest?.auditSeq ?? 0), note: 'Entries after the latest anchor are covered by the hash chain and the signed manifest now, and by the next anchor (one follows every settlement).',
          latestOnChainCheck: latestCheck, list: anchors},
        signatures: {alg: 'ML-DSA-65 (FIPS 204, post-quantum) + Ed25519, both over the same bytes', message: 'UTF-8("DalloPay attestation v1\\n") || canonical JSON of the statement',
          keys: keys ? publicAttestationKeys(keys, keyAnchor()) : null, manifest: signed},
        verify: {script: 'node scripts/verify-audit.mjs ' + publicUrl + '/api/audit/export', also: 'node scripts/verify-audit.mjs <downloaded file>',
          steps: ['recompute every entry hash and prev link', 'recompute the Merkle root', 'decode each anchor and compare it with the log prefix it names', 'read each anchor transaction from the Concordium wallet-proxy and compare the RegisterData bytes',
            'verify the ML-DSA-65 and Ed25519 signatures of the manifest and of each anchor attestation with OpenSSL', 'compare the public keys with the bytes of the key anchor transaction']}
      }
    },

    // ---- Merkle inclusion proof --------------------------------------------------------------------
    /**
     * Proof that one audit entry (an invoice's payment receipt, a settlement, a refusal…) is a leaf of
     * the Merkle tree whose root a RegisterData transaction put on Concordium. The answer carries the
     * entry itself, the sibling path and the anchor; a third party recomputes the leaf and the root and
     * reads the anchored bytes from the chain. `id`: an audit sequence number, an invoice id (DP-…: its
     * payment.settled entry), a settlement id (DS-…), an entry hash or a transaction hash.
     */
    async merkleProofFor(id) {
      const key = String(id ?? '').trim()
      let row = null
      if (/^\d{1,9}$/.test(key)) row = store.one('SELECT seq FROM audit WHERE seq=?', Number(key))
      else if (/^DP-[0-9a-f-]{36}$/.test(key)) row = store.one("SELECT seq FROM audit WHERE json_extract(data, '$.invoice')=? ORDER BY (type='payment.settled') DESC, seq LIMIT 1", key)
      else if (/^DS-[0-9a-f-]{36}$/.test(key)) row = store.one("SELECT seq FROM audit WHERE json_extract(data, '$.settlement')=? ORDER BY (type='settlement.completed') DESC, seq LIMIT 1", key)
      else if (/^[0-9a-f]{64}$/i.test(key)) row = store.one("SELECT seq FROM audit WHERE hash=? OR json_extract(data, '$.tx')=? ORDER BY seq LIMIT 1", key.toLowerCase(), key.toLowerCase())
      else throw new HttpError(400, 'invalid_id', 'Expected an audit sequence number, a DP-… invoice id, a DS-… settlement id, an entry hash or a transaction hash')
      if (!row) throw new HttpError(404, 'unknown_entry', 'No audit entry for this id')
      const seq = Number(row.seq)
      const entry = audit.entries(seq - 1, 1)[0]
      // The first finalized anchor whose tree includes this entry: its proof never changes afterwards.
      const a = store.one("SELECT * FROM anchors WHERE status='finalized' AND tx_hash IS NOT NULL AND audit_seq>=? ORDER BY audit_seq, id LIMIT 1", seq)
      const size = a ? Number(a.audit_seq) : (await audit.head()).seq
      const hashes = store.sql.all('SELECT hash FROM audit WHERE seq<=? ORDER BY seq', size).map(r => r.hash)
      const path = await merkleProof(hashes, seq - 1)
      const root = await merkleFold(entry.hash, path)
      const att = a ? store.one('SELECT body, created FROM attestations WHERE subject=?', 'anchor-seq:' + size) : null
      const invoiceId = entry.data?.invoice ?? null, inv = invoiceId ? store.invoice(invoiceId) : null
      return {
        type: 'dallopay.merkle-inclusion-proof.v1', id: key, anchored: !!a && root === a.merkle,
        entry, leaf: entry.hash, leafIndex: seq - 1, treeSize: size, path, root,
        algorithm: {leaf: 'SHA-256(canonical JSON of {seq, ts, type, data, prev}), keys sorted, no whitespace', node: 'SHA-256(0x01 || left || right)', oddLevel: 'the last node of an odd level is paired with itself',
          fold: 'start from the leaf; for each path step, hash (step.hash, acc) when position is "left", (acc, step.hash) when "right"'},
        anchor: a ? {auditSeq: size, merkle: a.merkle, head: a.head, txHash: a.tx_hash, block: a.block, anchoredAt: iso(a.created), explorer: txUrl(a.tx_hash), registerDataHex: a.payload_hex,
          registerData: 'CBOR map {t:"DPAUDIT", v:1, agent, seq, head, root}: root is this Merkle root, seq is the tree size', chainRead: TESTNET.walletProxy + '/v0/submissionStatus/' + a.tx_hash,
          attestation: att ? {...JSON.parse(att.body), signedAt: iso(att.created)} : null}
          : {pending: true, note: 'No on-chain anchor covers this entry yet. The path below is against the current log; an anchor follows every settlement, or POST /api/audit/anchor.'},
        receipt: inv && inv.status === 'PAID' ? {invoice: inv.id, asset: inv.asset, amount: inv.amount, payTo: inv.payTo, payer: inv.payer, txHash: inv.txHash, explorer: txUrl(inv.txHash), signedReceipt: publicUrl + '/api/receipts/' + inv.id} : null,
        verify: {browser: publicUrl + '/#audit', cli: 'node scripts/verify-proof.mjs ' + key, steps: ['hash the entry: it must equal leaf', 'fold leaf with path: it must equal root', 'read the anchor transaction from the Concordium wallet-proxy (chainRead)',
          'decode its registeredData (CBOR): root and seq must equal root and treeSize here']}
      }
    },

    // ---- The standing x402 resource ------------------------------------------------------------------
    /** GET /x402/pay: always answers 402 for the current standing invoice; a payment for any of our invoices is accepted. */
    async x402Standing(paymentHeader, {ip} = {}) {
      const resourceUrl = publicUrl + '/x402/pay'
      if (paymentHeader) {
        let id = null
        try { id = x402h.decodePaymentSignatureHeader(paymentHeader)?.accepted?.extra?.invoiceId ?? null } catch { /* refused below */ }
        if (!/^DP-[0-9a-f-]{36}$/.test(String(id ?? ''))) return json({error: 'invalid_payment_signature_header', message: 'accepted.extra.invoiceId must name the invoice this payment is for'}, 400)
        return api.x402(id, paymentHeader, resourceUrl, {ip})
      }
      assertRunning()
      return api.x402((await standingInvoice()).id, null, resourceUrl, {ip})
    },

    // ---- x402 Doctor, the independent checker -----------------------------------------------------
    /**
     * x402 Doctor's Concordium seller check (POST https://x402-doctor.fizzl.eu/api/v1/concordium/seller) on our
     * standing x402 resource, asked from this server at most once per doctorTtlMs; the answer is kept as received.
     */
    async doctorCheck({refresh = false} = {}) {
      const target = publicUrl + '/x402/pay'
      const row = store.one("SELECT v FROM settings WHERE k='doctor_check'")
      const cached = row ? JSON.parse(row.v) : null
      if (cached && !refresh && Date.now() - Date.parse(cached.checkedAt) < doctorTtlMs) return {...cached, cached: true}
      if (refresh && cached && Date.now() - Date.parse(cached.checkedAt) < 60000) return {...cached, cached: true}
      let answer = null, error = null, http = null
      try {
        const r = await doctorFetch(DOCTOR, {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json'}, body: JSON.stringify({url: target}), signal: AbortSignal.timeout(45000)})
        http = r.status
        const text = await r.text()
        try { answer = JSON.parse(text) } catch { error = 'answer is not JSON: ' + text.slice(0, 120) }
        if (r.status !== 200 && !error) error = 'HTTP ' + r.status + ': ' + String(answer?.error ?? '').slice(0, 160)
      } catch (e) { error = String(e?.message ?? e).slice(0, 160) }
      if (error && cached) return {...cached, cached: true, lastError: error}
      const value = {checker: 'x402 Doctor (x402-doctor.fizzl.eu, Fizzl)', request: {method: 'POST', url: DOCTOR, body: {url: target}}, http, checkedAt: new Date().toISOString(),
        verdict: answer?.badge?.verdict ?? null, proof: answer?.proof?.status ?? null, facts: answer?.proof?.facts ?? [], summary: answer?.badge?.summary ?? null, answer, error,
        reproduce: `curl -s -X POST ${DOCTOR} -H 'content-type: application/json' -d '{"url":"${target}"}'`}
      saveSetting('doctor_check', value)
      if (!error) await audit.append('doctor.checked', {target, verdict: value.verdict, proof: value.proof, facts: value.facts})
      return {...value, cached: false}
    },
    async doctorBadge() {
      const d = await api.doctorCheck().catch(() => null)
      const ok = d?.verdict === 'verified'
      const message = !d || d.error && !d.verdict ? 'not checked' : ok ? (d.proof === 'verified' ? 'verified · ZK proof verified' : 'verified') : String(d.verdict ?? 'no badge')
      const color = ok ? '#2ea043' : d?.verdict === 'partial' ? '#d29922' : d?.verdict ? '#cf222e' : '#6e7781'
      const label = 'x402 Doctor'
      const w = t => Math.ceil([...t].reduce((n, c) => n + (/[ilj.,:;|!' ·]/.test(c) ? 3.6 : /[mwMW@%]/.test(c) ? 9.5 : /[A-Z0-9]/.test(c) ? 7.4 : 6.4), 0)) + 12
      const lw = w(label), mw = w(message), x = s => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]))
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${lw + mw}" height="20" role="img" aria-label="${label}: ${x(message)}"><title>${label}: ${x(message)}${d?.checkedAt ? ' (checked ' + d.checkedAt + ')' : ''}</title><clipPath id="r"><rect width="${lw + mw}" height="20" rx="3" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#0b1830"/><rect x="${lw}" width="${mw}" height="20" fill="${color}"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="${lw / 2}" y="14" textLength="${lw - 12}" lengthAdjust="spacingAndGlyphs">${label}</text><text x="${lw + mw / 2}" y="14" textLength="${mw - 12}" lengthAdjust="spacingAndGlyphs">${x(message)}</text></g></svg>`
    },

    // ---- A judge's own wallet: pin an agent card's hash in CIS-8004 -------------------------------
    /** What the browser wallet will sign: register a test agent, or setAgentURI on one this demo pinned before. */
    async pinPlan({account} = {}) {
      const owner = normalizeAccount(account)
      const cardUrl = judgeCardUrl(owner)
      const sha256 = await sha256Hex(new TextEncoder().encode(judgeCard(publicUrl, owner)))
      let owned = []
      try { owned = ((await (await interopFetch(INDEXER_AGENTS(owner), {signal: AbortSignal.timeout(15000)})).json())?.agents ?? []).filter(a => a.owner_account === owner) } catch { /* the indexer is optional here */ }
      const mine = owned.find(a => a.agent_uri === cardUrl && a.status === 'Active') ?? null
      const le = id => { let n = BigInt(id), h = ''; for (let i = 0; i < 8; i++) { h += (n & 0xffn).toString(16).padStart(2, '0'); n >>= 8n } return h }
      const action = mine ? 'setAgentURI' : 'register'
      return {account: owner, action, contract: {index: 12802, subindex: 0, name: 'CIS-8004', registry: TESTNET.cis8004.text}, entrypoint: 'CIS-8004.' + action, cardUrl, sha256,
        tokenId: mine ? Number(mine.token_id) : null,
        parameters: mine ? {token_id: le(mine.token_id), agent_uri: {Some: [cardUrl]}, metadata_hash: {Some: [[...fromHex(sha256)]]}}
          : {agent_uri: {Some: [cardUrl]}, metadata_hash: {Some: [[...fromHex(sha256)]]}, external_reference: {None: []}, initial_metadata: []},
        schema: publicUrl + '/cis8004-schema.b64', energy: 30000,
        note: mine ? `Re-pins test agent #${mine.token_id}, which this demo created for your account.` : 'Registers a new test agent owned by your account; your other agents are not touched.'}
    },
    /** After the wallet sent it: the transaction is the account's, finalized, and the registry now holds the card's hash. */
    async pinResult({account, tx} = {}) {
      const owner = normalizeAccount(account)
      const hash = String(tx ?? '').toLowerCase()
      if (!/^[0-9a-f]{64}$/.test(hash)) throw new HttpError(400, 'invalid_hash', 'Expected a transaction hash')
      const s = await chain.status(hash)
      if (s.status !== 'finalized') return {state: 'waiting', status: s.status ?? 'absent', explorer: txUrl(hash)}
      if (s.outcome !== 'success' || s.sender !== owner) return {state: 'refused', reason: s.outcome !== 'success' ? 'the transaction was rejected on chain' : 'the transaction was not sent by this account', explorer: txUrl(hash)}
      const cardUrl = judgeCardUrl(owner)
      let agent = null
      try { agent = ((await (await interopFetch(INDEXER_AGENTS(owner), {signal: AbortSignal.timeout(15000)})).json())?.agents ?? []).filter(a => a.owner_account === owner && a.agent_uri === cardUrl).sort((x, y) => (y.last_event_block ?? 0) - (x.last_event_block ?? 0))[0] ?? null } catch { /* retried by the page */ }
      if (!agent) return {state: 'indexing', explorer: txUrl(hash), note: 'Finalized; waiting for the registry indexer to list the agent.'}
      const check = await checkCard({agentId: Number(agent.token_id), network: 'testnet', url: cardUrl}, {fetch: interopFetch})
      const row = store.one("SELECT seq FROM audit WHERE type='wallet.pinned' AND json_extract(data, '$.tx')=?", hash)
      const entry = row ? {seq: Number(row.seq)} : await audit.append('wallet.pinned', {tx: hash, account: owner, agentId: Number(agent.token_id), cardSha256: check.card.sha256, verdict: check.verdict})
      return {state: 'pinned', tx: hash, explorer: txUrl(hash), agentId: Number(agent.token_id), badge: check.agent?.badge ?? null, cardUrl, verdict: check.verdict, checks: check.checks, audit: entry.seq,
        cli: `npx github:Xx1132/dallopay-concordium-agent card ${Number(agent.token_id)}`}
    },

    // ---- Live health -----------------------------------------------------------------------------
    /** Three live checks for the header strip: the agent's badge, the Concordium node, the cross-chain relay path. */
    async liveHealth() {
      // Fresh for healthTtlMs; after that the last answer is returned at once (its checkedAt says when it
      // was measured) while a new measurement runs, so a slow public node never holds the page.
      const age = healthCache ? Date.now() - healthCache.at : Infinity
      if (healthTtlMs > 0 && age < healthTtlMs) return {...healthCache.value, cached: true}
      if (healthTtlMs > 0 && age < 120000) {
        if (!healthCache.refreshing) { healthCache.refreshing = true; background(api.measureHealth().catch(() => { healthCache.refreshing = false })) }
        return {...healthCache.value, cached: true, refreshing: true}
      }
      return {...await api.measureHealth(), cached: false}
    },
    async measureHealth() {
      const probe = async (fn, ms = 10000) => {
        const t0 = Date.now()
        let timer
        try {
          const v = await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(Error('no answer in ' + ms / 1000 + ' s')), ms) })])
          return {ok: v.ok !== false, ms: Date.now() - t0, ...v}
        } catch (e) { return {ok: false, ms: Date.now() - t0, error: String(e?.message ?? e).slice(0, 160)} }
        finally { clearTimeout(timer) }
      }
      const [badge, rpc, base, bundler, sol] = await Promise.all([
        probe(async () => { const r = await resolve(DALLOPAY.badge); return {ok: r.status === 'Active' && r.verified === true, status: r.status, verified: r.verified === true, cardHashMatches: r.checks?.card_hash_matches === true, owner: r.owner} }),
        probe(async () => { const n = await chain.network(); return {lastFinalizedHeight: n.lastFinalizedHeight ?? null, genesisMatches: true} }),
        probe(async () => ({block: Number(BigInt(await evm.call('eth_blockNumber', [])))})),
        probe(async () => {
          let last
          for (const b of AA.bundlers) {
            try { const eps = await aa.rpc(b, 'eth_supportedEntryPoints', []); return {ok: (eps ?? []).some(e => String(e).toLowerCase() === AA.entryPoint.toLowerCase()), host: new URL(b).host, entryPoint: AA.entryPoint} }
            catch (e) { last = e }
          }
          throw last ?? Error('no bundler configured')
        }),
        probe(async () => ({slot: Number(await solana.call('getSlot', [{commitment: 'finalized'}]))}))
      ])
      const parts = [base, bundler, sol]
      const relayState = !keys ? 'disabled' : parts.every(p => p.ok) ? 'ok' : parts.some(p => p.ok) ? 'degraded' : 'down'
      const value = {
        checkedAt: new Date().toISOString(), cacheSeconds: healthTtlMs / 1000, halt: haltState(),
        badge: {label: 'Agent #' + DALLOPAY.agentId + ' Badge ' + (badge.ok ? 'Valid' : badge.error ? 'Check Failed' : badge.status !== 'Active' ? badge.status : 'Unverified'), agentId: DALLOPAY.agentId, badge: DALLOPAY.badge,
          registry: 'CIS-8004 <' + TESTNET.cis8004.text + '>', source: TESTNET.registryMcp, ...badge},
        rpc: {label: 'Testnet RPC', network: 'Concordium ' + TESTNET.name, endpoint: TESTNET.grpcWeb.url, ...rpc},
        relayer: {label: 'Cross-Chain Relayer', ok: relayState === 'ok', state: relayState, treasuryKeys: !!keys,
          baseSepolia: {rpc: 'public Base Sepolia nodes', ...base}, bundler: {role: 'ERC-4337 bundler for the Base leg', ...bundler}, solanaDevnet: {rpc: 'public Solana devnet nodes', ...sol}}
      }
      value.overall = value.badge.ok && value.rpc.ok && value.relayer.ok && !value.halt.halted ? 'ok' : value.badge.ok && value.rpc.ok && !value.halt.halted ? 'degraded' : 'down'
      healthCache = {at: Date.now(), value}
      return value
    },

    // ---- Ecosystem interop -----------------------------------------------------------------------
    async checkSeller({url, method = 'GET', body} = {}, {ip} = {}) {
      if (ip && store.hit('interop:' + ip, 3600) > 20) throw new HttpError(429, 'rate_limited', 'Too many seller checks; try again later')
      const result = await guardSeller(url, {method: method === 'POST' ? 'POST' : 'GET', body: typeof body === 'string' ? body.slice(0, 2000) : body ? JSON.stringify(body).slice(0, 2000) : undefined,
        sender: payer?.address ?? null, resolve, fetchImpl: interopFetch})
      const entry = await audit.append('interop.checked', {url: result.url.slice(0, 200), verdict: result.verdict, identity: result.identity, code: result.code, agentId: result.agent?.agentId ?? null, payTo: result.requirements?.payTo ?? null})
      return {...result, audit: entry.seq}
    },
    interopRuns: () => ({...INTEROP_RECORD, production: PRODUCTION_INTEROP}),

    // ---- x402-guard, the open-source guard, run from this server -------------------------------------
    // The same file a developer runs as a CLI or imports (packages/guard/x402-guard.mjs): any x402
    // endpoint, any agent in the official Concordium registries (testnet or mainnet). Read-only.
    async guardCheck({url, method = 'GET', body, maxAmount} = {}, {ip} = {}) {
      if (ip && store.hit('guard:' + ip, 3600) > 30) throw new HttpError(429, 'rate_limited', 'Too many guard checks from this address; try again later')
      const target = sellerUrl(url)
      if (maxAmount != null && !/^\d{1,40}$/.test(String(maxAmount))) throw new HttpError(400, 'invalid_input', 'maxAmount is an integer in the smallest unit')
      const result = await checkEndpoint(target.href, {method: method === 'POST' ? 'POST' : 'GET', body: typeof body === 'string' ? body.slice(0, 2000) : body ? JSON.stringify(body).slice(0, 2000) : undefined,
        maxAmount: maxAmount != null ? String(maxAmount) : undefined, fetch: interopFetch})
      const entry = await audit.append('guard.checked', {url: result.url.slice(0, 200), verdict: result.verdict, code: result.code, agentId: result.agent?.agentId ?? null, network: result.agent?.network ?? null,
        cardSha256: result.card.sha256, vouched: result.payable.map(o => o.network).slice(0, 8)})
      return {...result, audit: entry.seq, cli: 'npx github:Xx1132/dallopay-concordium-agent check ' + JSON.stringify(result.url)}
    },
    async guardCard({agent, network = 'testnet'} = {}, {ip} = {}) {
      if (ip && store.hit('guard:' + ip, 3600) > 30) throw new HttpError(429, 'rate_limited', 'Too many guard checks from this address; try again later')
      if (!/^\d{1,9}$/.test(String(agent ?? '')) || !GUARD_NETWORKS[network]) throw new HttpError(400, 'invalid_input', 'Expected ?agent=<CIS-8004 agent id>&network=testnet|mainnet')
      const result = await checkCard({agentId: Number(agent), network}, {fetch: interopFetch})
      return {...result, cli: `npx github:Xx1132/dallopay-concordium-agent card ${Number(agent)} --network ${network}`}
    }
  }

  async function body(request) {
    try { return await request.json() } catch { throw new HttpError(400, 'invalid_json', 'Expected a JSON body') }
  }

  async function route(request) {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'
    const method = request.method
    const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
    if (method === 'OPTIONS') return new Response(null, {status: 204, headers: {'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, PAYMENT-SIGNATURE, mcp-protocol-version, mcp-session-id, accept', 'access-control-expose-headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE'}})
    let m
    if (path === '/' && method === 'GET') return new Response(renderUi({publicUrl}), {headers: {'content-type': 'text/html; charset=utf-8'}})
    if (path === '/deck' && method === 'GET') return new Response(renderDeck({publicUrl}), {headers: {'content-type': 'text/html; charset=utf-8'}})
    if (path === '/.well-known/attestation-keys.json') return json(api.attestationKeys())
    if (path === '/api/attest/key-anchor') return json(await api.verifyKeyAnchor())
    if (path === '/api/attest/verify' && method === 'POST') return json(api.verifyAttestation(await body(request)))
    if ((m = path.match(/^\/api\/receipts\/(DP-[0-9a-f-]{36})$/))) return json(await api.receipt(m[1]))
    if (path === '/api/settlements' && method === 'POST') return json(await api.settle(await body(request), {ip}), 201)
    if (path === '/api/settlements' && method === 'GET') return json(api.listSettlements())
    if ((m = path.match(/^\/api\/settlements\/gates\/(DP-[0-9a-f-]{36})$/))) return json(await api.settlementGates(m[1]))
    if ((m = path.match(/^\/api\/settlements\/((?:DS|DP)-[0-9a-f-]{36})\/verify$/))) return json(await api.verifySettlement(m[1]))
    if ((m = path.match(/^\/api\/settlements\/((?:DS|DP)-[0-9a-f-]{36})\/confirm$/)) && method === 'POST') return json(await api.confirmSettlement(m[1]))
    if ((m = path.match(/^\/api\/settlements\/((?:DS|DP)-[0-9a-f-]{36})$/))) return json(api.getSettlement(m[1]))
    if (path === '/api/interop/check' && method === 'POST') return json(await api.checkSeller(await body(request), {ip}))
    if (path === '/api/interop/runs') return json(api.interopRuns())
    if (path === '/api/guard/check' && method === 'POST') return json(await api.guardCheck(await body(request), {ip}))
    if (path === '/api/guard/card' && method === 'GET') return json(await api.guardCard({agent: url.searchParams.get('agent'), network: url.searchParams.get('network') ?? 'testnet'}, {ip}))
    if (path === '/x402/pay' && method === 'GET') return api.x402Standing(request.headers.get('PAYMENT-SIGNATURE'), {ip})
    if (path === '/.well-known/concordium-proof.json') return new Response(JSON.stringify(SELLER_PROOF), {headers: {'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=300'}})
    if (path === '/api/x402-doctor' && method === 'GET') return json(await api.doctorCheck({refresh: url.searchParams.get('refresh') === '1'}), 200, {'cache-control': 'no-store'})
    if (path === '/badge/x402-doctor.svg') return new Response(await api.doctorBadge(), {headers: {'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-cache, max-age=0', 'access-control-allow-origin': '*'}})
    if (path === '/api/wallet/pin-plan' && method === 'GET') return json(await api.pinPlan({account: url.searchParams.get('account')}))
    if (path === '/api/wallet/pin-result' && method === 'GET') return json(await api.pinResult({account: url.searchParams.get('account'), tx: url.searchParams.get('tx')}))
    if ((m = path.match(/^\/agents\/judge\/([1-9A-HJ-NP-Za-km-z]{50})\/agent-card\.json$/))) return new Response(judgeCard(publicUrl, normalizeAccount(m[1])), {headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}})
    if (path === '/openapi.json' && method === 'GET') return json(openapi(publicUrl), 200, {'cache-control': 'public, max-age=300'})
    if (path === '/api/kill-switch' && method === 'GET') return json(await api.killSwitch({gates: url.searchParams.get('gates') !== '0'}))
    if (path === '/api/kill-switch/run' && method === 'POST') return json(await api.runKillSwitch({ip}))
    if (path === '/.well-known/kill-switch-canary-card.json') return new Response(canaryCard(publicUrl), {headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}})
    if (path === '/api/admin/kill-switch' && method === 'PUT') {
      const auth = request.headers.get('authorization') ?? ''
      if (!adminToken || !timingSafeEqual(auth, 'Bearer ' + adminToken)) return json({error: 'unauthorized'}, 401)
      return json(await api.setKillSwitch(await body(request)))
    }
    if (path === '/.well-known/buyer-agent-2-card.json') return new Response(buyerCard2(publicUrl), {headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}})
    if (path === '/.well-known/buyer-agent-card.json') return new Response(buyerCard(publicUrl), {headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}})
    if (path === '/.well-known/agent-card.json' || path === '/.well-known/agent.json') return new Response(api.agentCard(), {headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}})
    if (path === '/mcp') return handleMcp(request, api)
    if (path === '/health') return json({ok: true})
    if (path === '/api/status') return json(await api.status())
    if ((m = path.match(/^\/api\/badge\/([A-Za-z0-9]{10,60})$/))) return json(await api.verifyMerchant(m[1]))
    if (path === '/api/cis8') return json(await api.crossChain({chain: url.searchParams.get('chain'), publicKey: url.searchParams.get('key'), badge: url.searchParams.get('badge') ?? DALLOPAY.badge}))
    if (path === '/api/invoices' && method === 'POST') return json(await api.createInvoice(await body(request), {ip}), 201)
    if (path === '/api/invoices' && method === 'GET') return json(api.listInvoices())
    if ((m = path.match(/^\/api\/invoices\/(DP-[0-9a-f-]{36})$/))) return json(api.getInvoice(m[1]))
    if ((m = path.match(/^\/api\/invoices\/(DP-[0-9a-f-]{36})\/direct$/)) && method === 'POST') return json(await api.directPayment(m[1], await body(request), {ip}))
    if ((m = path.match(/^\/x402\/invoices\/(DP-[0-9a-f-]{36})$/)) && method === 'GET') return api.x402(m[1], request.headers.get('PAYMENT-SIGNATURE'), `${publicUrl}/x402/invoices/${m[1]}`, {ip})
    if (path === '/facilitator/supported') return json(facilitator ? facilitator.supported() : {kinds: []})
    if ((path === '/facilitator/verify' || path === '/facilitator/settle') && method === 'POST') {
      if (!facilitator) return json({error: 'facilitator_unavailable'}, 503)
      if (haltState().halted) return json({isValid: false, success: false, invalidReason: 'agent_halted'}, 503)
      const {paymentPayload, paymentRequirements} = await body(request)
      const inv = store.invoice(paymentRequirements?.extra?.invoiceId)
      // This facilitator sponsors DalloPay invoices only: requirements must be the ones we issued.
      if (!inv || !sameRequirements(paymentRequirements, requirementsFor(inv, facilitator.feePayer))) return json({isValid: false, success: false, invalidReason: 'unknown_invoice_requirements'}, 400)
      if (path.endsWith('verify')) return json(await facilitator.verify(paymentPayload, paymentRequirements))
      const record = await resolve(inv.badge)
      const verdict = preflight({badgeRecord: record, invoice: inv, payTo: inv.payTo, phase: 'settle'})
      if (!verdict.ok) return json({success: false, errorReason: verdict.code, checks: verdict.checks}, verdict.status)
      const r = await api.facilitate(inv, paymentPayload, paymentRequirements)
      return json(r.ok ? {success: true, transaction: r.receipt.txHash, network: TESTNET.caip2, payer: r.receipt.payer} : {success: false, errorReason: r.error, transaction: r.transaction ?? ''}, r.ok ? 200 : r.status)
    }
    if (path === '/api/demo/payer/sign' && method === 'POST') return json(await api.demoPayerSign((await body(request)).invoiceId, {ip}))
    if (path === '/api/demo/revoked-badge') return json(await api.revokedBadge())
    if (path === '/api/demo/replay' && method === 'POST') return json(await api.replayDemo({ip}))
    if (path === '/api/health' && method === 'GET') return json(await api.liveHealth(), 200, {'cache-control': 'no-store'})
    if (path === '/api/audit/merkle-proof' && method === 'GET') return json(await api.merkleProofFor(url.searchParams.get('id')))
    if (path === '/api/audit/export' && method === 'GET') {
      const bundle = await api.auditExport()
      return json(bundle, 200, url.searchParams.get('download') === '0' ? {} : {'content-disposition': `attachment; filename="dallopay-audit-evidence-seq${bundle.log.count ? bundle.log.entries.at(-1).seq : 0}.json"`})
    }
    if (path === '/api/audit' && method === 'GET') return json(await api.auditLog({after: url.searchParams.get('after'), limit: url.searchParams.get('limit')}))
    if (path === '/api/audit/anchor' && method === 'POST') return json(await api.anchorNow({ip}))
    if ((m = path.match(/^\/api\/audit\/anchors\/([0-9a-f]{64})$/i))) return json(await api.verifyAnchor(m[1]))
    if ((m = path.match(/^\/api\/tx\/([0-9a-f]{64})$/i))) return json(await api.tx(m[1]))
    if (path === '/api/plt') return json(await api.plts())
    if ((m = path.match(/^\/api\/plt\/([A-Za-z0-9.%-]{1,128})$/))) return json(await api.plt(decodeURIComponent(m[1])))
    if (path === '/api/zk/request' && method === 'POST') return json(await api.zkRequest(await body(request), {ip}), 201)
    if (path === '/api/zk/verify' && method === 'POST') return json(await api.zkVerify(await body(request)))
    if (path === '/api/zk/demo-holder' && method === 'POST') return json(await api.zkDemoHolder(await body(request), {ip}))
    if (path === '/api/admin/halt' && method === 'PUT') {
      const auth = request.headers.get('authorization') ?? ''
      if (!adminToken || !timingSafeEqual(auth, 'Bearer ' + adminToken)) return json({error: 'unauthorized'}, 401)
      return json(await api.setHalt(await body(request)))
    }
    if (path === '/api/admin/attestation-key-anchor' && method === 'POST') {
      const auth = request.headers.get('authorization') ?? ''
      if (!adminToken || !timingSafeEqual(auth, 'Bearer ' + adminToken)) return json({error: 'unauthorized'}, 401)
      return json(await api.anchorAttestationKeys())
    }
    if (path === '/api/admin/zk-demo-holder' && method === 'PUT') {
      const auth = request.headers.get('authorization') ?? ''
      if (!adminToken || !timingSafeEqual(auth, 'Bearer ' + adminToken)) return json({error: 'unauthorized'}, 401)
      return json(api.setDemoHolder(await body(request)))
    }
    if ((m = path.match(/^\/api\/zk\/([0-9a-f]{32})$/))) return json(api.zkSession(m[1]))
    return json({error: 'not_found'}, 404)
  }

  return {
    api, audit, facilitator,
    async fetch(request) {
      try { return await route(request) }
      catch (error) {
        if (error instanceof HttpError) return json({error: error.code, message: error.message, ...error.details}, error.status)
        return json({error: 'internal_error', message: error.message}, error.status && error.status >= 400 && error.status < 600 ? 502 : 500)
      }
    }
  }
}
