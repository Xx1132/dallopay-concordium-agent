// DalloPay's buyer agent pays any x402 resource on Concordium testnet, including other teams' sellers.
// Before signing, the seller's PAYMENT-REQUIRED is checked against the spend mandate (src/mandate.js);
// a refused purchase signs nothing. The key comes from a file and is never printed.
//
//   PAYER_KEY_FILE=… PAYER_ADDRESS=… node scripts/pay-x402.mjs <url> [out.json]
import { readFileSync, writeFileSync } from 'node:fs'
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs'
import { payX402, pltInfo } from '../src/x402.js'
import { createChain } from '../src/chain.js'
import { loadAccount } from '../src/keys.js'
import { checkMandate, DEFAULT_MANDATE } from '../src/mandate.js'
import { accountBadge } from '../src/registry.js'
import { TESTNET, txUrl } from '../src/config.js'

const [url, out] = process.argv.slice(2)
if (!url) throw Error('usage: node scripts/pay-x402.mjs <url> [out.json]')
const payer = loadAccount(readFileSync(process.env.PAYER_KEY_FILE, 'utf8'), process.env.PAYER_ADDRESS)
const chain = createChain({grpcClient: new ConcordiumGRPCNodeClient(TESTNET.grpc.host, TESTNET.grpc.port, credentials.createSsl(), {timeout: 15000})})
const steps = []
const started = new Date().toISOString()
const result = await payX402(url, {chain, sender: payer.address, signer: payer.signer, tokenDecimals: async id => (await pltInfo(id)).decimals}, {
  log: s => { steps.push(s); console.log(JSON.stringify(s)) },
  // Agent-to-agent: look up the seller's CIS-8004 badge before signing; REQUIRE_SELLER_BADGE=1 makes it a hard rule.
  mandate: async req => checkMandate(req, {sender: payer.address, seller: await accountBadge(req.payTo),
    mandate: {...DEFAULT_MANDATE, requireSellerBadge: process.env.REQUIRE_SELLER_BADGE === '1'}})
})
const tx = result.paymentResponse?.transaction ?? result.body?.tx_hash ?? result.body?.payment?.transaction ?? null
const record = {started, url, payer: payer.address, requirements: result.requirements, refusedBeforeSigning: !!result.refusedBeforeSigning,
  status: result.status, paymentResponse: result.paymentResponse, transaction: tx, explorer: tx ? txUrl(tx) : null, steps, body: result.body}
console.log(JSON.stringify({status: record.status, transaction: tx, explorer: record.explorer, refusedBeforeSigning: record.refusedBeforeSigning}))
if (out) writeFileSync(out, JSON.stringify(record, null, 1) + '\n')
process.exit(0)
