// Browser module, bundled to public/static/zk-wallet.js. Asks Concordium Wallet for Web for a
// zero-knowledge presentation answering an anchored VerificationRequestV1.
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm'
import { detectConcordiumProvider } from '@concordium/browser-wallet-api-helpers'
import { AccountAddress, AccountTransactionType, CcdAmount, DataBlob } from '@concordium/web-sdk'

/** Ask Concordium Wallet for Web to send a CCD transfer with memo (the payer signs and pays its own fee). Returns the transaction hash. */
export async function payWithMemo({to, microCcd, memoHex}) {
  const provider = await detectConcordiumProvider(5000)
  const account = await provider.connect()
  if (!account) throw Error('No account selected in Concordium Wallet')
  const memo = new DataBlob(Uint8Array.from(memoHex.match(/../g), h => parseInt(h, 16)).buffer)
  return provider.sendTransaction(account, AccountTransactionType.TransferWithMemo,
    {amount: CcdAmount.fromMicroCcd(BigInt(microCcd)), toAddress: AccountAddress.fromBase58(to), memo})
}

export async function prove(requestJson) {
  const provider = await detectConcordiumProvider(5000)
  const request = VerificationRequestV1.fromJSON(requestJson)
  const presentation = await provider.requestVerifiablePresentationV1(request)
  return typeof presentation.toJSON === 'function' ? presentation.toJSON() : presentation
}
