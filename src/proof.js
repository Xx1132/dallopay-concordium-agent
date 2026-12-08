// Strict payment-proof checks for the x402 paywall. A payment reaches an invoice in one of two forms:
//  - a signed sponsored transaction in PAYMENT-SIGNATURE (nothing is on chain yet), or
//  - the hash of a transfer the payer already sent itself (memo = invoice id).
// Both are compared with the invoice before anything is sponsored or accepted: who pays, who is paid,
// which asset, and the amount as an exact integer (BigInt, smallest unit). Every refusal has its own
// HTTP 402 error code, and a proof that already settled an invoice is refused from the replay ledger
// (store.js, payment_proofs) without touching the chain.
import { Cbor } from '@concordium/web-sdk'
import { Transaction } from '@concordium/web-sdk/transactions'

export const PAYMENT_ERRORS = Object.freeze({
  payment_replayed: 'This payment already settled an invoice. A payment settles exactly one invoice.',
  payment_wrong_recipient: 'The payment does not go to the address this invoice names (payTo).',
  payment_insufficient_amount: 'The payment is smaller than the invoice amount.',
  payment_amount_mismatch: 'The payment is not exactly the invoice amount.',
  payment_wrong_asset: 'The payment is in another asset than the invoice.',
  payment_wrong_sender: 'The sender is not the payer named in the proof, or the payee is paying itself.',
  payment_wrong_invoice: 'The transaction memo does not name this invoice.',
  payment_not_finalized: 'The transaction is not finalized on Concordium.',
  payment_failed_on_chain: 'The transaction was rejected on chain.',
  payment_proof_malformed: 'Expected payload.transactionHash: a 64-character transaction hash.'
})

export const nonceKey = (sender, nonce) => `nonce:${sender}:${nonce}`
export const txKey = hash => 'tx:' + String(hash).toLowerCase()

/** Smallest-unit integer as BigInt, or null: no floats, no signs, no exponent, no empty string. */
export function units(v) {
  const s = typeof v === 'bigint' ? v.toString() : typeof v === 'string' || typeof v === 'number' ? String(v) : ''
  return /^\d{1,60}$/.test(s) ? BigInt(s) : null
}

/** null when paid === required; otherwise the error code for an underpayment or any other difference. */
export function amountError(paid, required) {
  const p = units(paid), r = units(required)
  if (p === null || r === null) return 'payment_amount_mismatch'
  return p === r ? null : p < r ? 'payment_insufficient_amount' : 'payment_amount_mismatch'
}

/**
 * What a signed (not yet submitted) x402 payment would do on chain, read from the transaction itself
 * and never from the `accepted` block the payer attaches to it. null when it cannot be decoded: the
 * facilitator's own rules refuse it then.
 */
export function signedPaymentFacts(paymentPayload) {
  try {
    const tx = Transaction.signableFromJSON(paymentPayload?.payload?.signedTransaction)
    const base = {sender: tx.header.sender.toString(), nonce: tx.header.nonce.value.toString()}
    const p = tx.payload
    if (p.toAddress) return {...base, asset: 'CCD', recipient: p.toAddress.toString(), amount: units(p.amount?.microCcdAmount)}
    if (p.operations) {
      const ops = Cbor.decode(p.operations, 'TokenOperation[]')
      const t = ops.length === 1 ? ops[0].transfer : null
      return {...base, asset: p.tokenId?.value ?? null, recipient: t ? t.recipient.address.toString() : null, amount: t ? units(t.amount.value) : null}
    }
    return {...base, asset: null, recipient: null, amount: null}
  } catch { return null }
}

const verdict = checks => {
  const first = checks.find(c => !c.pass)
  return {ok: !first, code: first?.code ?? null, message: first ? PAYMENT_ERRORS[first.code] : null, checks: checks.map(({code, ...c}) => c)}
}

/** A signed payment against its invoice. */
export function checkSignedPayment(inv, facts) {
  const amount = amountError(facts.amount, inv.amount)
  return verdict([
    {id: 'recipient_is_payTo', label: 'The signed transfer pays the invoice payTo', pass: facts.recipient === inv.payTo, detail: `${facts.recipient ?? 'none'} vs ${inv.payTo}`, code: 'payment_wrong_recipient'},
    {id: 'asset_matches', label: 'The signed transfer is in the invoice asset', pass: facts.asset === inv.asset, detail: `${facts.asset ?? 'unknown'} vs ${inv.asset}`, code: 'payment_wrong_asset'},
    {id: 'amount_exact', label: 'The signed amount equals the invoice amount (BigInt, smallest unit)', pass: !amount, detail: `${facts.amount ?? 'unreadable'} vs ${inv.amount}`, code: amount ?? 'payment_amount_mismatch'},
    {id: 'payer_is_not_payee', label: 'The payer is not the payee', pass: facts.sender !== inv.payTo, detail: facts.sender, code: 'payment_wrong_sender'}
  ])
}

/**
 * A finalized transfer (wallet-proxy submission status `s`) against its invoice. `memoMatches` tells
 * whether the memo names this invoice; `claimedPayer` is the sender the proof says it has, if any.
 */
export function checkTransferProof(inv, s, {memoMatches, claimedPayer = null} = {}) {
  const amount = amountError(s.amount, inv.amount)
  const checks = [
    {id: 'finalized', label: 'Finalized on Concordium', pass: s.status === 'finalized', detail: s.status, code: 'payment_not_finalized'},
    {id: 'success', label: 'Succeeded on chain', pass: s.outcome === 'success', detail: s.outcome, code: 'payment_failed_on_chain'},
    {id: 'recipient_is_payTo', label: 'Recipient is the invoice payTo', pass: !!s.to && s.to === inv.payTo, detail: s.to, code: 'payment_wrong_recipient'},
    {id: 'amount_exact', label: 'Amount equals the invoice amount (BigInt, smallest unit)', pass: !amount, detail: `${s.amount} vs ${inv.amount}`, code: amount ?? 'payment_amount_mismatch'},
    {id: 'memo_is_invoice', label: 'Memo names this invoice', pass: !!memoMatches, detail: s.memo, code: 'payment_wrong_invoice'},
    {id: 'payer_is_not_payee', label: 'The payer is not the payee', pass: !!s.sender && s.sender !== inv.payTo, detail: s.sender, code: 'payment_wrong_sender'}
  ]
  if (claimedPayer) checks.push({id: 'payer_is_claimed', label: 'The on-chain sender is the payer named in the proof', pass: s.sender === claimedPayer, detail: `${s.sender} vs ${claimedPayer}`, code: 'payment_wrong_sender'})
  return verdict(checks)
}
