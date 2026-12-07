// Register DalloPay's testnet settlement keys (Base EVM + Solana) in the CIS-8 External Key
// Registry <12801,0> under the merchant account that owns badge #1776, then prove the link with
// owner_of_key. Keys are read from files outside the repository and never printed.
//
//   SETTLEMENT_KEYS_FILE=../keys/settlement.json MERCHANT_KEY_FILE=../keys/sign-A.hex \
//   MERCHANT_ADDRESS=3adrt6... node scripts/cis8-register.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs'
import { buildRegistration, estimateUpdate, generateSettlementKeys, submitUpdate } from '../src/cis8.js'
import { ownerOfKey } from '../src/registry.js'
import { createChain } from '../src/chain.js'
import { loadAccount } from '../src/keys.js'
import { DALLOPAY, TESTNET, txUrl } from '../src/config.js'

const keysFile = process.env.SETTLEMENT_KEYS_FILE
if (!keysFile || !process.env.MERCHANT_KEY_FILE) throw Error('Set SETTLEMENT_KEYS_FILE and MERCHANT_KEY_FILE')
if (!existsSync(keysFile)) writeFileSync(keysFile, JSON.stringify(generateSettlementKeys(), null, 1), {mode: 0o600})
const keys = JSON.parse(readFileSync(keysFile, 'utf8'))
const merchant = loadAccount(readFileSync(process.env.MERCHANT_KEY_FILE, 'utf8'), process.env.MERCHANT_ADDRESS ?? DALLOPAY.merchantAccount)
if (merchant.address !== DALLOPAY.merchantAccount) throw Error('Merchant key is not the badge owner')
const chain = createChain({grpcClient: new ConcordiumGRPCNodeClient(TESTNET.grpc.host, TESTNET.grpc.port, credentials.createSsl(), {timeout: 15000})})

for (const kind of ['base', 'solana']) {
  const before = await ownerOfKey(kind, keys[kind].publicKeyHex)
  if (before.owner === merchant.address) { console.log(kind, keys[kind].address, 'already registered to', before.owner); continue }
  const reg = await buildRegistration(kind, keys, merchant.address)
  const cost = await estimateUpdate({sender: merchant.address, parameterHex: reg.parameterHex, receiveName: reg.receiveName})
  if (!cost?.success && cost?.success !== undefined) throw Error(`${kind}: dry-run rejected ${JSON.stringify(cost).slice(0, 300)}`)
  const hash = await submitUpdate({chain, sender: merchant.address, signer: merchant.signer, parameterHex: reg.parameterHex, receiveName: reg.receiveName, energy: cost.energy})
  const fin = await chain.waitFinal(hash, 120000)
  const after = await ownerOfKey(kind, keys[kind].publicKeyHex)
  console.log(JSON.stringify({kind, address: keys[kind].address, publicKeyHex: keys[kind].publicKeyHex, tx: hash, outcome: fin.outcome, explorer: txUrl(hash), ownerOfKey: after}))
}
