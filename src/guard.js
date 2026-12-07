// Pre-flight Guard: runs before an invoice is created, before a 402 challenge is issued and again
// before the facilitator sponsors and submits a payment. Any failed check stops the flow before a
// transaction exists, with 403 (identity/ownership), 400 (expired/malformed) or 409 (reuse).
import { nowSeconds } from './util.js'

const check = (id, label, pass, detail) => ({id, label, pass: !!pass, detail})

/**
 * @param ctx.badgeRecord  result of registry.resolveBadge (live CIS-8004 + card hash)
 * @param ctx.invoice      the invoice as stored (or the draft for creation)
 * @param ctx.payTo        the address that will receive funds
 * @param ctx.zkVerified   whether a Concordium ID proof session is verified (for high value)
 * @param ctx.crossChain   optional result of registry.verifyCrossChainLink
 * @param ctx.phase        'create' | 'challenge' | 'settle'
 */
export function preflight({badgeRecord, invoice, payTo, zkVerified, highValue, crossChain, phase, txHashUsed}) {
  const checks = []
  const b = badgeRecord
  checks.push(check('badge_registry', 'Badge issued by official testnet CIS-8004 <12802,0>', b?.checks?.registry_contract && b?.checks?.network_testnet && b?.checks?.token_address_matches, b?.badge))
  checks.push(check('badge_active', 'CIS-8004 badge status is Active', b?.status === 'Active', b?.status ?? 'unknown'))
  checks.push(check('card_hash', 'Agent card SHA-256 equals on-chain metadata hash', b?.checks?.card_hash_matches, b?.card?.sha256 ? `${b.card.sha256.slice(0, 16)}… vs ${String(b.metadataHash).slice(0, 16)}…` : (b?.card?.error ?? 'not fetched')))
  const recipients = [b?.owner, b?.agentWallet].filter(Boolean)
  checks.push(check('payto_owner', 'payTo equals the badge owner or its registered agent wallet', recipients.includes(payTo), `payTo ${payTo ?? '—'}; owner ${b?.owner ?? '—'}`))
  if (invoice && phase !== 'create') {
    checks.push(check('invoice_open', 'Invoice is open (not paid, not in settlement)', invoice.status === 'OPEN', invoice.status))
    checks.push(check('invoice_unexpired', 'Invoice has not expired', invoice.expires > nowSeconds(), new Date(invoice.expires * 1000).toISOString()))
    checks.push(check('invoice_payto_pinned', 'payTo matches the address pinned when the invoice was issued', invoice.payTo === payTo, invoice.payTo))
  }
  if (txHashUsed !== undefined) checks.push(check('tx_unused', 'Transaction hash not used by another invoice', !txHashUsed, txHashUsed ? 'reused' : 'fresh'))
  if (highValue) checks.push(check('zk_identity', 'Concordium ID zero-knowledge proof (18+) verified for this high-value invoice', zkVerified, zkVerified ? 'verified' : 'proof required'))
  if (crossChain) checks.push(check('cis8_link', `CIS-8 links the ${crossChain.chain} payout key to the badge owner`, crossChain.linked, crossChain.owner ?? 'no active registration'))

  const failed = checks.filter(c => !c.pass)
  const first = failed[0]
  const status = !first ? 200
    : ['invoice_open', 'tx_unused'].includes(first.id) ? 409
    : ['invoice_unexpired'].includes(first.id) ? 400
    : 403
  return {ok: failed.length === 0, status, code: first ? 'guard_' + first.id : null, reason: first?.label ?? null, checks}
}
