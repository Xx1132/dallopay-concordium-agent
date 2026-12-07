// Browser module, bundled to public/static/zk-wallet.js. Asks Concordium Wallet for Web for a
// zero-knowledge presentation answering an anchored VerificationRequestV1.
import { VerificationRequestV1 } from '@concordium/web-sdk/wasm'
import { detectConcordiumProvider } from '@concordium/browser-wallet-api-helpers'

export async function prove(requestJson) {
  const provider = await detectConcordiumProvider(5000)
  const request = VerificationRequestV1.fromJSON(requestJson)
  const presentation = await provider.requestVerifiablePresentationV1(request)
  return typeof presentation.toJSON === 'function' ? presentation.toJSON() : presentation
}
