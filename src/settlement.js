// Cross-chain identity-gated settlement. After a Concordium payment is final, DalloPay settles the
// merchant's proceeds on another chain, but only to the payout wallet the merchant bound to its
// CIS-8004 badge owner in the CIS-8 registry, and only if every identity gate holds:
//   1. the Concordium payment is finalized and pays the invoice (re-read from the chain),
//   2. the seller's CIS-8004 badge verifies (Active, card hash = on-chain hash),
//   3. the buyer is a CIS-8004 agent with a verified badge,
//   4. the buyer's Verify & Access proof (age >= 18, zero-knowledge) is verified for this invoice,
//   5. CIS-8 owner_of_key says the destination key belongs to the badge owner.
// Each leg is a real Solana devnet / Base Sepolia transfer from DalloPay's settlement treasury whose
// memo names the Concordium payment. A treasury without test funds gives a signed transaction that is
// not broadcast, labelled as such. The receipt is signed with ML-DSA-65 and Ed25519.
import { TESTNET, DALLOPAY, txUrl } from './config.js'
import { HttpError, nowSeconds, toHex, sha256Hex, canonicalJson, fromHex } from './util.js'
import { solanaAddress, evmAddress } from './cis8.js'
import { SOLANA_DEVNET, signTransfer, solanaKey } from './solana.js'
import { BASE_SEPOLIA, signEip1559 } from './evm.js'
import { signStatement } from './attest.js'

// Test-network mirror of the invoice amount: one smallest unit (microCCD, or the PLT's smallest unit)
// becomes one lamport on Solana devnet and one gwei on Base Sepolia. Not an exchange rate.
export const MIRROR = Object.freeze({rule: '1 smallest invoice unit = 1 lamport (Solana devnet) = 1 gwei (Base Sepolia); a test value, not an exchange rate', maxUnits: 1_000_000n})
const check = (id, label, pass, detail) => ({id, label, pass: !!pass, detail})

export const SETTLEMENT_SCHEMA = `CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY, invoice TEXT NOT NULL UNIQUE, status TEXT NOT NULL, receipt TEXT, attestation TEXT, created INTEGER NOT NULL)`

export function createSettlement({store, chain, audit, reg, resolve, keys, solana, evm, settlementKeys, accountBadge, anchorLater, pltTransfer}) {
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
    const leg = {network: SOLANA_DEVNET.caip2, chain: 'Solana devnet', address: to, addressExplorer: SOLANA_DEVNET.addressExplorer(to), unit: 'lamports', amount: units.toString(), memo, from: keys.solana.address}
    // One request at a time: public devnet nodes rate-limit bursts.
    let balance, destBalance, rentMin, blockhash
    try {
      balance = await solana.balance(keys.solana.address)
      destBalance = await solana.balance(to)
      rentMin = BigInt(await solana.call('getMinimumBalanceForRentExemption', [0]))
      blockhash = await solana.blockhash()
    } catch (error) {
      // Public devnet RPC refuses Cloudflare Worker addresses. The agent still signs the transfer (its
      // transaction id is that signature) over a recent blockhash the caller read from devnet, and anyone
      // can relay it; the chain then shows whether it landed. A wrong blockhash only makes it invalid.
      if (!relayBlockhash) throw error
      const signed = signTransfer({secret: keys.solana.secret, publicKey: keys.solana.publicKey, to, lamports: units, memo, recentBlockhash: relayBlockhash})
      return {...leg, status: 'signed_for_relay', txHash: signed.signature, explorerUrl: SOLANA_DEVNET.explorer(signed.signature), signedTransactionBase64: btoa(String.fromCharCode(...signed.tx)),
        relay: 'Submit with Solana sendTransaction (base64); the transaction id is the agent’s signature, fixed before broadcast', workerRpc: error.message.slice(0, 160)}
    }
    // A new Solana account must receive at least the rent-exempt minimum on its first transfer.
    let lamports = units
    if (destBalance === 0n && lamports < rentMin) { lamports = rentMin; leg.rentTopUp = `first transfer to a new account: ${rentMin} lamports (rent-exempt minimum)` }
    leg.amount = lamports.toString()
    const signed = signTransfer({secret: keys.solana.secret, publicKey: keys.solana.publicKey, to, lamports, memo, recentBlockhash: blockhash})
    if (balance < lamports + 10_000n) {
      return {...leg, status: 'signed_not_broadcast', signature: signed.signature, signedTransactionBase64: btoa(String.fromCharCode(...signed.tx)),
        reason: `settlement treasury ${keys.solana.address} holds ${balance} lamports on devnet; the signed transfer was not broadcast`}
    }
    const signature = await solana.send(signed.tx)
    const fin = await solana.waitFinalized(signature, 75000)
    const read = fin.status === 'finalized' ? await solana.readTransfer(signature) : null
    const matches = !!read && read.success && read.to === to && read.from === keys.solana.address && read.lamports === lamports.toString() && read.memo === memo
    return {...leg, status: matches ? 'settled' : (fin.status === 'failed' ? 'failed' : 'submitted'), txHash: signature, explorerUrl: SOLANA_DEVNET.explorer(signature), slot: fin.slot, readBack: read, matches}
  }

  async function baseLeg(memo, units) {
    const to = evmAddress(settlementKeys.base)
    const wei = units * 1_000_000_000n
    const leg = {network: BASE_SEPOLIA.caip2, chain: 'Base Sepolia', address: to, addressExplorer: BASE_SEPOLIA.addressExplorer(to), unit: 'wei', amount: wei.toString(), memo, from: keys.base.address}
    const [balance, nonce, fees] = await Promise.all([evm.balance(keys.base.address), evm.nonce(keys.base.address), evm.fees()])
    const data = new TextEncoder().encode(memo)
    const signed = signEip1559({secret: keys.base.secret, nonce, ...fees, to, value: wei, data})
    if (balance < wei + BigInt(signed.gas) * fees.maxFeePerGas) {
      return {...leg, status: 'signed_not_broadcast', txHash: signed.hash, signedTransaction: signed.raw,
        reason: `settlement treasury ${keys.base.address} holds ${balance} wei on Base Sepolia; the signed transfer was not broadcast (it stays valid for nonce ${nonce})`}
    }
    const hash = await evm.send(signed.raw)
    const rcpt = await evm.waitReceipt(hash, 60000)
    const read = rcpt.status === 'success' ? await evm.readTransfer(hash) : null
    const matches = !!read && read.success && read.to?.toLowerCase() === to.toLowerCase() && read.from?.toLowerCase() === keys.base.address.toLowerCase() && read.value === wei.toString() && read.memo === memo
    return {...leg, status: matches ? 'settled' : rcpt.status, txHash: hash, explorerUrl: BASE_SEPOLIA.explorer(hash), block: rcpt.block, readBack: read, matches}
  }

  const view = row => row && {id: row.id, invoice: row.invoice, status: row.status, receipt: JSON.parse(row.receipt), attestation: row.attestation ? JSON.parse(row.attestation) : null, created: Number(row.created)}

  return {
    gates: async invoiceId => {
      const inv = store.invoice(invoiceId)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      const g = await gates(inv)
      return {invoice: invoiceId, ok: g.ok, checks: g.checks}
    },

    async settle(invoiceId, {chains = ['solana', 'base'], ip, solanaBlockhash} = {}) {
      const inv = store.invoice(invoiceId)
      if (!inv) throw new HttpError(404, 'unknown_invoice', 'Unknown invoice')
      const done = store.one('SELECT * FROM settlements WHERE invoice=?', invoiceId)
      if (done) return {...view(done), reused: true}
      if (solanaBlockhash != null) { try { solanaKey(String(solanaBlockhash)) } catch { throw new HttpError(400, 'invalid_blockhash', 'solanaBlockhash must be a base58 Solana blockhash') } }
      if (ip && store.hit('settle:' + ip, 3600) > 6) throw new HttpError(429, 'rate_limited', 'Too many settlements from this address; try again later')
      if (store.hit('settle-day', 86400) > 60) throw new HttpError(429, 'rate_limited', 'Daily settlement budget reached')
      const units = BigInt(inv.amount)
      if (units > MIRROR.maxUnits) throw new HttpError(400, 'settlement_limit', `Test settlements mirror at most ${MIRROR.maxUnits} smallest units`)
      const g = await gates(inv)
      if (!g.ok) {
        const failed = g.checks.filter(c => !c.pass)
        const entry = await audit.append('settlement.blocked', {invoice: invoiceId, failed: failed.map(c => c.id)})
        throw new HttpError(403, 'settlement_gate_' + failed[0].id, failed[0].label, {checks: g.checks, audit: entry.seq})
      }
      const id = 'DS-' + crypto.randomUUID()
      // Claim the invoice before any leg is signed: one settlement per payment.
      try { store.sql.all('INSERT INTO settlements(id,invoice,status,receipt,created) VALUES (?,?,?,?,?)', id, invoiceId, 'SETTLING', '{}', nowSeconds()) }
      catch { throw new HttpError(409, 'already_settling', 'This payment is already being settled') }
      const memo = `dallopay:settle:v1:${id}:ccd:${inv.txHash}`
      const legs = []
      for (const kind of chains) {
        if (!settlementKeys[kind]) continue
        try { legs.push(kind === 'solana' ? await solanaLeg(memo, units, solanaBlockhash ? String(solanaBlockhash) : null) : await baseLeg(memo, units)) }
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
        mirror: MIRROR.rule,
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
          const read = await evm.readTransfer(l.txHash)
          legs.push({chain: l.chain, txHash: l.txHash, onChain: !!read, matches: !!read && read.success && read.to?.toLowerCase() === l.address.toLowerCase() && read.value === l.amount && read.memo === l.memo, readBack: read})
        } else legs.push({chain: l.chain, status: l.status, onChain: false, note: l.reason ?? l.error ?? null})
      }
      const src = await chain.status(s.receipt.source.txHash)
      return {settlement: s.id, status: s.status, source: {txHash: s.receipt.source.txHash, finalized: src.status === 'finalized', outcome: src.outcome},
        legs, attestation: verifyAttestation(s.attestation), receipt: s.receipt}
    }
  }
}
