// Concordium ID / Verify & Access gate (VerificationRequestV1 -> VerifiablePresentationV1).
// Flow, following the SDK's protocol:
//  1. Verifier builds a request (context + identity claims), anchors its hash on chain with
//     RegisterData (CBOR "CCDVRA"), and hands the request to the holder's wallet.
//  2. The wallet returns a zero-knowledge presentation; nothing but the proven statements leaves it.
//  3. Verifier checks the proofs against on-chain credential data and stores only an audit
//     record hash, anchored on chain as "CCDVAA". No personal attributes are persisted.
import { IdentityProviderDID, TransactionHash } from '@concordium/web-sdk'
import { VerificationRequestV1, VerifiablePresentationV1, VerificationAuditRecordV1 } from '@concordium/web-sdk/wasm'
import { toHex, randomHex, HttpError, nowSeconds } from './util.js'

export const ZK_PURPOSES = Object.freeze({
  'merchant-settlement': {label: 'Merchant settlement: prove you are 18 or older', minimumAge: 18},
  'high-value-invoice': {label: 'High-value invoice: prove you are 18 or older', minimumAge: 18},
  'cross-chain-settlement': {label: 'Cross-chain settlement: prove you are 18 or older', minimumAge: 18}
})

// Testnet identity providers (indices 0-4 are the test/notabene providers listed by the wallet-proxy).
export const TESTNET_IDPS = [0, 1, 2, 3, 4]

export function buildClaims(purpose) {
  const p = ZK_PURPOSES[purpose]
  if (!p) throw new HttpError(400, 'invalid_purpose', 'Unknown verification purpose')
  const issuers = TESTNET_IDPS.map(i => new IdentityProviderDID('Testnet', i))
  return VerificationRequestV1.claimsBuilder()
    .addAccountOrIdentityClaims(issuers, b => b.addMinimumAge(p.minimumAge))
    .getClaims()
}

export function buildRequestDraft({purpose, sessionId = randomHex(16), resource}) {
  const nonce = crypto.getRandomValues(new Uint8Array(32))
  const context = VerificationRequestV1.createSimpleContext(nonce, sessionId, resource, `DalloPay ${purpose}`)
  const claims = buildClaims(purpose)
  const anchor = VerificationRequestV1.createAnchor(context, claims, {app: 'DalloPay', purpose})
  return {sessionId, context, claims, anchor, anchorHash: toHex(VerificationRequestV1.computeAnchorHash(context, claims))}
}

export const finishRequest = (draft, anchorTx) =>
  VerificationRequestV1.create(draft.context, draft.claims, TransactionHash.fromHexString(anchorTx))

/**
 * Verify a presentation against its request. `grpc` must be a ConcordiumGRPCClient (credential
 * data and the identity provider keys are read from the chain). Returns the audit record and the
 * CBOR anchor bytes to register; the caller submits the anchor.
 */
export async function verifyPresentation({requestJson, presentationJson, sessionId, grpc}) {
  const request = VerificationRequestV1.fromJSON(requestJson)
  const presentation = VerifiablePresentationV1.fromJSON(presentationJson)
  const result = await VerificationAuditRecordV1.createChecked(sessionId, request, presentation, grpc, 'Testnet')
  if (result.type !== 'success') return {verified: false, reason: String(result.error?.message ?? result.error ?? 'verification failed')}
  const record = result.result ?? result.value
  return {
    verified: true,
    anchor: VerificationAuditRecordV1.createAnchor(record, {app: 'DalloPay'}),
    anchorHash: toHex(VerificationAuditRecordV1.computeAnchorHash(record, {app: 'DalloPay'})),
    checkedAt: nowSeconds()
  }
}

export const decodeRequestAnchor = bytes => VerificationRequestV1.decodeAnchor(bytes)

/**
 * Demo holder: answer an anchored request with a testnet identity (issued by the Test IDP) whose
 * commitment input the operator uploaded. This is what a holder's wallet computes locally; it lets
 * judges without a Concordium identity see the real proof and verification. Proves only the
 * requested statements (age range); no attribute value is revealed.
 */
export async function demoPresentation({requestJson, input, grpc}) {
  const request = VerificationRequestV1.fromJSON(requestJson)
  const claims = request.subjectClaims.map(c => VerifiablePresentationV1.createIdentityClaims('Testnet', input.ipInfo.ipIdentity, c.statements))
  const presentation = await VerifiablePresentationV1.createFromAnchor(grpc, request, claims, [input], [])
  return presentation.toJSON()
}
