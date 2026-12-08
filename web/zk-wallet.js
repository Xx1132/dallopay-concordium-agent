// Browser module, bundled to public/static/zk-wallet.js. Everything here only asks Concordium Wallet for Web to sign:
// the page never sees a key. Used for the zero-knowledge proof, payments from the judge's own wallet, and pinning an
// agent card's hash in CIS-8004 from the judge's own account.
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm'
import { detectConcordiumProvider, SchemaType } from '@concordium/browser-wallet-api-helpers'
import { AccountAddress, AccountTransactionType, CcdAmount, ContractAddress, DataBlob, Energy, ReceiveName } from '@concordium/web-sdk'

export const TESTNET_GENESIS = '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796'
let provider = null

/** Connect Concordium Wallet for Web. Returns {account, testnet} (testnet null when the wallet does not say). */
export async function connect() {
  provider = await detectConcordiumProvider(5000)
  const account = await provider.connect()
  if (!account) throw Error('No account selected in Concordium Wallet')
  let chain = null
  try { chain = await provider.getSelectedChain?.() } catch { /* older wallets */ }
  const testnet = typeof chain === 'string' ? chain.toLowerCase().startsWith(TESTNET_GENESIS) : null
  return {account, testnet}
}
const ready = async () => provider ?? (await connect(), provider)
const bytes = hex => Uint8Array.from(String(hex).match(/../g) ?? [], h => parseInt(h, 16))

/** Ask Concordium Wallet for Web to send a CCD transfer with memo (the payer signs and pays its own fee). Returns the transaction hash. */
export async function payWithMemo({to, microCcd, memoHex, account}) {
  const p = await ready()
  const from = account ?? await p.connect()
  if (!from) throw Error('No account selected in Concordium Wallet')
  return p.sendTransaction(from, AccountTransactionType.TransferWithMemo,
    {amount: CcdAmount.fromMicroCcd(BigInt(microCcd)), toAddress: AccountAddress.fromBase58(to), memo: new DataBlob(bytes(memoHex).buffer)})
}

/** Ask the wallet to call the CIS-8004 registry (register or setAgentURI) with the plan the agent prepared. */
export async function pinCard(plan, schemaBase64) {
  const p = await ready()
  return p.sendTransaction(plan.account, AccountTransactionType.Update, {
    amount: CcdAmount.zero(),
    address: ContractAddress.create(BigInt(plan.contract.index), BigInt(plan.contract.subindex)),
    receiveName: ReceiveName.fromString(plan.entrypoint),
    maxContractExecutionEnergy: Energy.create(BigInt(plan.energy))
  }, plan.parameters, {type: SchemaType.Module, value: schemaBase64.trim()})
}

export async function prove(requestJson) {
  const p = provider ?? await detectConcordiumProvider(5000)
  const request = VerificationRequestV1.fromJSON(requestJson)
  const presentation = await p.requestVerifiablePresentationV1(request)
  return typeof presentation.toJSON === 'function' ? presentation.toJSON() : presentation
}
