// Cross-chain identity-gated settlement. After a Concordium payment is final, DalloPay settles the
// merchant's proceeds on another chain, but only to the payout wallet the merchant bound to its
// CIS-8004 badge owner in the CIS-8 registry, and only if every identity gate holds:
//   1. the Concordium payment is finalized and pays the invoice (re-read from the chain),
//   2. the seller's CIS-8004 badge verifies (Active, card hash = on-chain hash),
//   3. the buyer is a CIS-8004 agent with a verified badge,
//   4. the buyer's Verify & Access proof (age >= 18, zero-knowledge) is verified for this invoice,
//   5. CIS-8 owner_of_key says the destination key belongs to the badge owner.
// The amount is the invoice's USD value at a market quote taken at settlement time (src/quote.js).
// Base Sepolia leg: a real transaction with no funds needed. The treasury is an ERC-4337 account whose
// gas Base's public Sepolia paymaster sponsors; it calls DalloTestSettlementDollar.settle(), which
// credits tDUSD (a test token) to the merchant's CIS-8-bound address once per memo.
// Solana devnet leg: a System transfer + memo signed by the treasury key; with no devnet SOL it is
// returned signed and labelled as not broadcast. Every memo names the Concordium payment.
// The receipt is signed with ML-DSA-65 and Ed25519.
import { TESTNET, DALLOPAY, txUrl } from './config.js'
import { HttpError, nowSeconds, toHex, sha256Hex, canonicalJson, fromHex } from './util.js'
import { solanaAddress, evmAddress } from './cis8.js'
import { SOLANA_DEVNET, signTransfer, solanaKey } from './solana.js'
import { BASE_SEPOLIA } from './evm.js'
import { encode } from './aa.js'
import { signStatement } from './attest.js'

// A test settlement carries at most this much value (micro-USD at the quote).
export const MAX_SETTLEMENT_MICRO_USD = 2_000_000n
const check = (id, label, pass, detail) => ({id, label, pass: !!pass, detail})

export const SETTLEMENT_SCHEMA = `CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY, invoice TEXT NOT NULL UNIQUE, status TEXT NOT NULL, receipt TEXT, attestation TEXT, created INTEGER NOT NULL)`

export function createSettlement({store, chain, audit, reg, resolve, keys, solana, evm, aa, baseSettlement, quote, catalog, settlementKeys, accountBadge, anchorLater, pltTransfer, attest}) {
  store.sql.all(SETTLEMENT_SCHEMA)

  async function gates(inv) {
    const checks = []
    const s = inv.txHash ? await chain.status(inv.txHash) : null
    const token = s && inv.asset !== 'CCD' ? await pltTransfer(chain, inv.txHash) : null
    const paid = inv.status === 'PAID' && s?.status === 'finalized' && s?.outcome === 'success' &&
      (inv.asset === 'CCD' ? s.to === inv.payTo && String(s.amount) === inv.amount : token?.recipient === inv.payTo && String(token?.amount) === inv.amount)
    checks.push(check('payment_final', 'Concordium payment is finalized and pays this invoice exactly (re-read from the chain)', paid,
      inv.txHash ? `${inv.txHash.slice(0, 16)}… ${s?.status ?? 'unknown'}` : inv.status))
    const seller = await resolve(inv.badge)
    checks.push(check('seller_badge', `Seller CIS-8004 badge #${seller.tokenId} is Active and its card hash matches the chain`, seller.verified, seller.status))
    const buyer = inv.payer ? await accountBadge(inv.payer) : {verified: false, reason: 'no payer'}
    checks.push(check('buyer_badge', 'Buyer is a CIS-8004 agent with a verified badge', buyer.verified, buyer.verified ? `#${buyer.tokenId} ${buyer.badge}` : buyer.reason))
    const zk = inv.zkSession ? store.one("SELECT id, status, audit_anchor_tx FROM zk_sessions WHERE id=?", inv.zkSession) : null
    checks.push(check('zk_age_18', 'Buyer’s Verify & Access proof (age ≥ 18, zero-knowledge) is verified for this invoice', zk?.status === 'VERIFIED',
      zk ? `${zk.status}; audit anchor ${zk.audit_anchor_tx?.slice(0, 16) ?? '—'}…` : 'no proof attached to the invoice'))
    const links = {}
    for (const kind of ['solana', 'base']) {
      if (!settlementKeys[kind]) continue
      const link = await reg.verifyCrossChainLink(seller, kind, settlementKeys[kind])
      links[kind] = link
      checks.push(check('cis8_' + kind, `CIS-8 binds the ${link.chain} payout key to the badge owner`, link.linked, link.owner ?? 'no active registration'))
    }
    return {checks, ok: checks.every(c => c.pass), seller, buyer, zk, links, source: s}
  }

  async function solanaLeg(memo, units, relayBlockhash) {
    const to = solanaAddress(settlementKeys.solana)
    const leg = {network: SOLANA_DEVNET.caip2, chain: 'Solana devnet', address: to, addressExplorer: SOLANA_DEVNET.addressExplorer(to), asset: 'SOL', unit: 'lamports', amount: units.toString(), memo, from: keys.solana.address, dallopayAssetId: 'solana:sol'}
    if (units <= 0n) return {...leg, status: 'skipped', reason: 'the invoice value rounds to 0 lamports at the quote'}
    // A recent blockhash: the caller's (read from devnet in the browser) or one this server can get.
    // A wrong blockhash only makes the transaction invalid.
    const blockhash = relayBlockhash ?? await solana.blockhash()
    // Sign first. The transaction id is this signature, so the receipt names the transfer whatever happens next.
    const signed = signTransfer({secret: keys.solana.secret, publicKey: keys.solana.publicKey, to, lamports: units, memo, recentBlockhash: blockhash})
    const out = {...leg, status: 'signed_for_relay', txHash: signed.signature, explorerUrl: SOLANA_DEVNET.explorer(signed.signature), signedTransactionBase64: btoa(String.fromCharCode(...signed.tx)),
      relay: 'Anyone can submit these bytes with Solana sendTransaction (base64); submitting twice is harmless. The transaction id is the agent\u2019s signature, fixed before broadcast.'}
    // Best effort from this server: public devnet nodes often refuse or rate-limit Cloudflare addresses.
    // Whatever fails here, the leg keeps its transaction id and stays signed_for_relay until someone reads it back.
    try {
      await solana.send(signed.tx)
      out.broadcastBy = 'agent'
      const fin = await solana.waitFinalized(signed.signature, 30000)
      if (fin.status === 'failed') return {...out, status: 'failed', onChainError: fin.err ?? null}
      const read = fin.status === 'finalized' ? await solana.readTransfer(signed.signature) : null
      if (read && read.success && read.to === to && read.from === keys.solana.address && read.lamports === units.toString() && read.memo === memo) return {...out, status: 'settled', slot: fin.slot, readBack: read, matches: true}
      out.note = 'submitted by the agent; this server has not read its finality back yet'
    } catch (error) { out.workerRpc = error.message.slice(0, 160) }
    return out
  }

  async function baseLeg(memo, amount) {
    const to = evmAddress(settlementKeys.base)
    const {token, treasuryAccount} = baseSettlement
    const leg = {network: BASE_SEPOLIA.caip2, chain: 'Base Sepolia', address: to, addressExplorer: BASE_SEPOLIA.addressExplorer(to), asset: 'tDUSD', token,
      tokenExplorer: BASE_SEPOLIA.addressExplorer(token), unit: 'micro-tDUSD (6 decimals)', amount: amount.toString(), memo, from: treasuryAccount, dallopayAssetId: 'base:usdc',
      method: 'ERC-4337 user operation from the treasury account; gas sponsored by Base\u2019s public Sepolia paymaster; DalloTestSettlementDollar.settle(merchant, amount, memo)'}
    if (amount <= 0n) return {...leg, status: 'skipped', reason: 'the invoice value rounds to 0 micro-USD at the quote'}
    const r = await aa.send({ownerSecret: keys.base.secret, owner: keys.base.address, sender: treasuryAccount, callData: encode.execute(token, 0n, encode.settle(to, amount, memo))})
    if (!r.txHash) return {...leg, status: 'submitted', userOpHash: r.userOpHash, bundler: r.bundler}
    const read = await aa.readSettlement(r.txHash, token)
    const matches = r.success === true && !!read?.event && read.success && read.merchant.toLowerCase() === to.toLowerCase() && read.amount === amount.toString() && read.memo === memo
    return {...leg, status: matches ? 'settled' : 'failed', txHash: r.txHash, explorerUrl: BASE_SEPOLIA.explorer(r.txHash), block: r.block, userOpHash: r.userOpHash, paymaster: r.paymaster, bundler: r.bundler, readBack: read, matches}
  }

  // A relayed leg is confirmed afterwards: the agent reads it back from the chain and signs what it saw.
  const confirmationOf = id => { const r = store.one('SELECT body FROM attestations WHERE subject=?', 'settlement-confirmed:' + id); return r ? JSON.parse(r.body) : null }
  const view = row => row && {id: row.id, invoice: row.invoice, status: row.status, receipt: JSON.parse(row.receipt), attestation: row.attestation ? JSON.parse(row.attestation) : null,
    relayConfirmation: confirmationOf(row.id), created: Number(row.created)}

  return {
    gates: async invoiceId => {
      const inv = store.invoice(invoiceId)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      const g = await gates(inv)
      return {invoice: invoiceId, ok: g.ok, checks: g.checks}
    },

    async settle(invoiceId, {chains = ['base', 'solana'], ip, solanaBlockhash, budget = true} = {}) {
      const inv = store.invoice(invoiceId)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      const done = store.one('SELECT * FROM settlements WHERE invoice=?', invoiceId)
      if (done) return {...view(done), reused: true}
      if (solanaBlockhash != null) { try { solanaKey(String(solanaBlockhash)) } catch { throw new HttpError(400, 'invalid_blockhash', 'solanaBlockhash must be a base58 Solana blockhash') } }
      if (ip && store.hit('settle:' + ip, 3600) > 12) throw new HttpError(429, 'rate_limited', 'Too many settlements from this address; try again later')
      // budget:false is the kill-switch demo retrying a settlement it expects to be refused; it has its own limit.
      if (budget && store.hit('settle-day', 86400) > 60) throw new HttpError(429, 'rate_limited', 'Daily settlement budget reached')
      const g = await gates(inv)
      if (!g.ok) {
        const failed = g.checks.filter(c => !c.pass)
        const entry = await audit.append('settlement.blocked', {invoice: invoiceId, failed: failed.map(c => c.id)})
        throw new HttpError(403, 'settlement_gate_' + failed[0].id, failed[0].label, {checks: g.checks, audit: entry.seq})
      }
      // Every gate held: price the invoice now. No quote, no settlement.
      const q = await quote(inv)
      if (BigInt(q.microUsd) > MAX_SETTLEMENT_MICRO_USD) throw new HttpError(400, 'settlement_limit', `Test settlements carry at most ${MAX_SETTLEMENT_MICRO_USD / 1_000_000n} USD of value`)
      const dallopay = await catalog(['base:usdc', 'solana:sol'])
      const id = 'DS-' + crypto.randomUUID()
      // Claim the invoice before any leg is signed: one settlement per payment.
      try { store.sql.all('INSERT INTO settlements(id,invoice,status,receipt,created) VALUES (?,?,?,?,?)', id, invoiceId, 'SETTLING', '{}', nowSeconds()) }
      catch { throw new HttpError(409, 'already_settling', 'This payment is already being settled') }
      const memo = `dallopay:settle:v1:${id}:ccd:${inv.txHash}`
      const legs = []
      for (const kind of chains) {
        if (!settlementKeys[kind]) continue
        try { legs.push(kind === 'solana' ? await solanaLeg(memo, BigInt(q.lamports), solanaBlockhash ? String(solanaBlockhash) : null) : await baseLeg(memo, BigInt(q.microUsd))) }
        catch (error) { legs.push({chain: kind === 'solana' ? 'Solana devnet' : 'Base Sepolia', status: 'error', error: error.message}) }
      }
      const status = legs.some(l => l.status === 'settled') ? 'SETTLED' : legs.some(l => l.status === 'signed_for_relay') ? 'SIGNED_FOR_RELAY'
        : legs.every(l => l.status === 'signed_not_broadcast') ? 'SIGNED' : 'PARTIAL'
      const receipt = {
        type: 'dallopay.settlement-receipt.v1', receiptId: id, status, issuedAt: new Date().toISOString(),
        issuer: {service: 'DalloPay Trusted Payment Agent', website: DALLOPAY.website, agentId: DALLOPAY.agentId, badge: DALLOPAY.badge, registry: TESTNET.cis8004.text},
        invoice: {id: inv.id, asset: inv.asset, amount: inv.amount, decimals: inv.decimals},
        source: {network: TESTNET.caip2, chain: 'Concordium testnet', txHash: inv.txHash, explorerUrl: txUrl(inv.txHash), block: inv.block, payer: inv.payer, payTo: inv.payTo},
        identity: {sellerBadge: {agentId: g.seller.tokenId, badge: g.seller.badge, status: g.seller.status, cardHashMatches: !!g.seller.checks?.card_hash_matches},
          buyerAgent: {agentId: g.buyer.tokenId, badge: g.buyer.badge, account: inv.payer}, zk: {session: g.zk.id, statement: 'age >= 18', auditAnchorTx: g.zk.audit_anchor_tx, explorerUrl: txUrl(g.zk.audit_anchor_tx)},
          cis8: Object.fromEntries(Object.entries(g.links).map(([k, l]) => [k, {namespace: l.key.namespace, publicKeyHex: l.key.public_key_hex, owner: l.owner, linked: l.linked, registry: TESTNET.cis8.text}]))},
        gates: g.checks.map(({id: cid, pass, detail}) => ({id: cid, pass, detail})),
        quote: q,
        dallopay: {note: 'each destination names the asset of DalloPay\u2019s production catalog it stands for on a test network (tDUSD for base:usdc, devnet SOL for solana:sol)', ...dallopay},
        destinations: legs
      }
      const attestation = signStatement(keys, receipt)
      store.sql.all('UPDATE settlements SET status=?, receipt=?, attestation=? WHERE id=?', status, JSON.stringify(receipt), JSON.stringify(attestation), id)
      const entry = await audit.append('settlement.completed', {settlement: id, invoice: invoiceId, status, receiptSha256: await sha256Hex(canonicalJson(receipt)),
        legs: legs.map(l => ({chain: l.chain, status: l.status, tx: l.txHash ?? l.signature ?? null}))})
      anchorLater?.('settlement.completed')
      return {...view(store.one('SELECT * FROM settlements WHERE id=?', id)), audit: entry.seq}
    },

    get(id) {
      const row = store.one('SELECT * FROM settlements WHERE id=? OR invoice=?', id, id)
      if (!row) throw new HttpError(404, 'unknown_settlement', 'Unknown settlement')
      return view(row)
    },
    list: () => store.sql.all('SELECT * FROM settlements ORDER BY created DESC LIMIT 20').map(view),

    /** After anyone relayed the agent-signed Solana transfer: read it back and sign the confirmation. */
    async confirm(id) {
      const s = this.get(id)
      if (s.relayConfirmation) return {...s, reused: true}
      const leg = (s.receipt.destinations ?? []).find(l => l.status === 'signed_for_relay')
      if (!leg) throw new HttpError(409, 'nothing_to_confirm', 'This settlement has no relayed leg')
      let read
      try { read = await solana.readTransfer(leg.txHash) } catch (e) { throw new HttpError(503, 'solana_unreachable', 'No Solana devnet node answered this server just now; the transfer can still be read from any node: ' + e.message.slice(0, 120)) }
      if (!read) throw new HttpError(409, 'not_on_chain', 'That transaction is not finalized on Solana devnet (not relayed yet)')
      const matches = read.success && read.to === leg.address && read.from === leg.from && read.lamports === leg.amount && read.memo === leg.memo
      if (!matches) throw new HttpError(409, 'relay_mismatch', 'The transaction on chain does not match the signed leg', {readBack: read})
      attest('settlement-confirmed:' + s.id, {type: 'dallopay.settlement-relay-confirmation.v1', receiptId: s.id, network: leg.network, txHash: leg.txHash, slot: read.slot, to: read.to, lamports: read.lamports, memo: read.memo, finalized: true})
      store.sql.all("UPDATE settlements SET status='SETTLED' WHERE id=?", s.id)
      await audit.append('settlement.relay_confirmed', {settlement: s.id, chain: leg.chain, tx: leg.txHash, slot: read.slot})
      anchorLater?.('settlement.relay_confirmed')
      return this.get(s.id)
    },

    /** Re-check a settlement from the chains: each leg read back, and the receipt signatures. */
    async verify(id, verifyAttestation) {
      const s = this.get(id)
      const legs = []
      for (const l of s.receipt.destinations ?? []) {
        if ((l.status === 'settled' || l.status === 'signed_for_relay') && l.network === SOLANA_DEVNET.caip2) {
          let read
          try { read = await solana.readTransfer(l.txHash) } catch (e) { legs.push({chain: l.chain, txHash: l.txHash, onChain: null, note: 'this server could not reach a Solana devnet node (' + e.message.slice(0, 120) + '); read it from your side: scripts/verify.mjs'}); continue }
          legs.push({chain: l.chain, txHash: l.txHash, onChain: !!read, matches: !!read && read.success && read.to === l.address && read.lamports === l.amount && read.memo === l.memo, readBack: read})
        } else if (l.status === 'settled' && l.network === BASE_SEPOLIA.caip2) {
          const read = await aa.readSettlement(l.txHash, l.token)
          legs.push({chain: l.chain, txHash: l.txHash, onChain: !!read, matches: !!read?.event && read.success && read.merchant.toLowerCase() === l.address.toLowerCase() && read.amount === l.amount && read.memo === l.memo,
            memoUsedOnce: await aa.isSettled(l.token, l.memo), readBack: read})
        } else legs.push({chain: l.chain, status: l.status, onChain: false, note: l.reason ?? l.error ?? null})
      }
      const src = await chain.status(s.receipt.source.txHash)
      return {settlement: s.id, status: s.status, source: {txHash: s.receipt.source.txHash, finalized: src.status === 'finalized', outcome: src.outcome},
        legs, attestation: verifyAttestation(s.attestation), receipt: s.receipt}
    }
  }
}
