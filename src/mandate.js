// Payer-side spend mandate: what DalloPay's own buyer agent may sign when it pays someone else's x402
// resource. Checked against the seller's PAYMENT-REQUIRED before any transaction is built or signed,
// so a refusal costs nothing and leaves no transaction behind.
import { TESTNET } from './config.js'

export const DEFAULT_MANDATE = Object.freeze({
  network: TESTNET.caip2,
  assets: Object.freeze({CCD: 50_000n, EUDemo: 1_000_000n}), // per purchase, smallest unit (0.05 CCD, 1 EUDemo)
  dailyMicroCcd: 200_000n,                                    // 0.2 CCD per day across purchases
  maxTimeoutSeconds: 600,
  requireSponsor: true,                                        // only fee-sponsored payments (payer fee 0)
  requireSellerBadge: false                                    // when true, the payee must hold a verified CIS-8004 badge
})

/**
 * @param requirements one x402 `accepts` entry from the seller
 * @param ctx {sender, spentToday (bigint, smallest unit of the same asset), deny (Set of addresses), mandate}
 * @returns {ok, code, checks: [{id, pass, detail}]}
 */
export function checkMandate(requirements, {sender, spentToday = 0n, deny = new Set(), mandate = DEFAULT_MANDATE, seller = null} = {}) {
  const r = requirements ?? {}
  const asset = !r.asset || String(r.asset).toUpperCase() === 'CCD' ? 'CCD' : String(r.asset)
  const amount = /^\d+$/.test(String(r.amount ?? '')) ? BigInt(r.amount) : null
  const cap = mandate.assets[asset]
  const feePayer = r.extra?.feePayer ?? null
  const checks = [
    {id: 'scheme_exact', pass: r.scheme === 'exact', detail: r.scheme},
    {id: 'network_pinned', pass: r.network === mandate.network, detail: r.network},
    {id: 'asset_allowed', pass: cap != null, detail: asset},
    {id: 'amount_within_per_purchase_cap', pass: amount != null && cap != null && amount > 0n && amount <= cap, detail: `${r.amount} <= ${cap ?? 'none'}`},
    {id: 'amount_within_daily_cap', pass: amount != null && (asset !== 'CCD' || spentToday + amount <= mandate.dailyMicroCcd), detail: asset === 'CCD' ? `${spentToday} + ${r.amount} <= ${mandate.dailyMicroCcd}` : 'per-purchase cap only'},
    {id: 'fee_sponsored', pass: !mandate.requireSponsor || !!feePayer, detail: feePayer},
    {id: 'sponsor_is_not_payer', pass: feePayer !== sender, detail: feePayer},
    {id: 'payee_is_not_payer', pass: !!r.payTo && r.payTo !== sender, detail: r.payTo},
    {id: 'payee_not_denied', pass: !deny.has(r.payTo), detail: r.payTo},
    {id: 'seller_badge', pass: !mandate.requireSellerBadge || !!seller?.verified, detail: seller ? (seller.verified ? `#${seller.tokenId} ${seller.badge}` : seller.reason) : 'not checked'},
    {id: 'timeout_bounded', pass: Number(r.maxTimeoutSeconds) > 0 && Number(r.maxTimeoutSeconds) <= mandate.maxTimeoutSeconds, detail: r.maxTimeoutSeconds}
  ]
  const failed = checks.find(c => !c.pass)
  return {ok: !failed, code: failed ? 'mandate_' + failed.id : null, checks}
}
