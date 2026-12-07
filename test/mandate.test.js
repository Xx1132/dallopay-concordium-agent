// Payer-side spend mandate: DalloPay's buyer agent checks a seller's x402 terms before it signs anything.
import test from 'node:test'
import assert from 'node:assert/strict'
import { encodePaymentRequiredHeader } from '@x402/core/http'
import { checkMandate } from '../src/mandate.js'
import { payX402 } from '../src/x402.js'
import { TESTNET } from '../src/config.js'
import { addr } from './helpers.js'

const SENDER = addr(2)
const terms = (over = {}) => ({scheme: 'exact', network: TESTNET.caip2, amount: '10000', asset: 'CCD', payTo: addr(7), maxTimeoutSeconds: 300, extra: {feePayer: addr(7)}, ...over})
const code = (over, ctx = {}) => checkMandate(terms(over), {sender: SENDER, ...ctx}).code

test('mandate: an ordinary sponsored 0.01 CCD purchase passes every check', () => {
  const v = checkMandate(terms(), {sender: SENDER})
  assert.equal(v.ok, true)
  assert.equal(v.checks.length, 10)
})

test('mandate: each hostile or out-of-policy term is refused with its own code', () => {
  assert.equal(code({amount: '50001'}), 'mandate_amount_within_per_purchase_cap')
  assert.equal(code({}, {spentToday: 195_000n}), 'mandate_amount_within_daily_cap')
  assert.equal(code({network: 'ccd:9dd9ca4d19e9393877d2c44b70f89acb'}), 'mandate_network_pinned')
  assert.equal(code({asset: 'SCAMCOIN'}), 'mandate_asset_allowed')
  assert.equal(code({extra: {}}), 'mandate_fee_sponsored')
  assert.equal(code({extra: {feePayer: SENDER}}), 'mandate_sponsor_is_not_payer')
  assert.equal(code({payTo: SENDER}), 'mandate_payee_is_not_payer')
  assert.equal(code({}, {deny: new Set([addr(7)])}), 'mandate_payee_not_denied')
  assert.equal(code({maxTimeoutSeconds: 86400}), 'mandate_timeout_bounded')
  assert.equal(code({scheme: 'upto'}), 'mandate_scheme_exact')
  assert.equal(code({amount: '1000000', asset: 'EUDemo'}), null, '1 EUDemo is within the PLT cap')
  assert.equal(code({amount: '1000001', asset: 'EUDemo'}), 'mandate_amount_within_per_purchase_cap')
})

test('mandate: payX402 refuses an overpriced seller before building or signing a transaction', async () => {
  const required = {x402Version: 2, resource: {url: 'https://seller.test/r', mimeType: 'application/json'}, accepts: [terms({amount: '5000000'})]}
  let calls = 0
  const fetchImpl = async () => { calls++; return new Response('{}', {status: 402, headers: {'PAYMENT-REQUIRED': encodePaymentRequiredHeader(required)}}) }
  const nonceRead = () => { throw Error('must not touch the chain') }
  const r = await payX402('https://seller.test/r', {chain: {reserveNonce: nonceRead, nextNonce: nonceRead}, sender: SENDER, signer: null},
    {fetchImpl, mandate: req => checkMandate(req, {sender: SENDER})})
  assert.equal(r.refusedBeforeSigning, true)
  assert.equal(r.mandate.code, 'mandate_amount_within_per_purchase_cap')
  assert.equal(calls, 1, 'no second request carrying a payment')
})
