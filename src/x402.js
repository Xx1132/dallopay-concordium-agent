// HTTP x402 v2, scheme `exact`, on Concordium with V1 sponsored transactions.
//  Resource server : builds PaymentRequirements and the 402 challenge (PAYMENT-REQUIRED header)
//  Payer           : builds a V1 transfer naming the facilitator as sponsor, signs as sender only
//  Facilitator     : the official @x402/concordium facilitator scheme (9 verification rules),
//                    with a signer that adds the sponsor signature and submits to testnet
// The payer spends exactly the invoice amount and 0 CCD in fees; the sponsor pays the fee.
import { AccountAddress, Cbor, CborAccountAddress, CcdAmount, SequenceNumber, TokenAmount, TokenId, TokenOperationType, TransactionExpiry } from '@concordium/web-sdk'
import { Transaction } from '@concordium/web-sdk/transactions'
import { ExactConcordiumScheme as FacilitatorScheme } from '@x402/concordium/exact/facilitator'
import {
  encodePaymentRequiredHeader, decodePaymentRequiredHeader, encodePaymentSignatureHeader,
  decodePaymentSignatureHeader, encodePaymentResponseHeader, decodePaymentResponseHeader
} from '@x402/core/http'
import { LIMITS, TESTNET } from './config.js'
import { jsonSafe, nowSeconds, fetchJson } from './util.js'

export const X402_VERSION = 2
export const headers = {encodePaymentRequiredHeader, decodePaymentRequiredHeader, encodePaymentSignatureHeader, decodePaymentSignatureHeader, encodePaymentResponseHeader, decodePaymentResponseHeader}

export function requirementsFor(invoice, feePayer) {
  return {
    scheme: 'exact',
    network: TESTNET.caip2,
    amount: invoice.amount,
    asset: invoice.asset,
    payTo: invoice.payTo,
    maxTimeoutSeconds: LIMITS.x402TimeoutSeconds,
    extra: {feePayer, invoiceId: invoice.id, badge: invoice.badge, agentId: invoice.tokenId, decimals: invoice.decimals, merchant: 'DalloPay', buyerBadge: invoice.buyerBadgeRequired ? 'required' : 'optional'}
  }
}

export function paymentRequired(invoice, feePayer, resourceUrl, error = 'PAYMENT-SIGNATURE header is required', {routeTemplate = '/x402/invoices/:id'} = {}) {
  return {
    x402Version: X402_VERSION, error,
    resource: {url: resourceUrl, description: invoice.description || `DalloPay invoice ${invoice.id}`, mimeType: 'application/json'},
    accepts: [requirementsFor(invoice, feePayer)],
    extensions: {bazaar: bazaarFor(invoice, routeTemplate)}
  }
}

/**
 * x402 Bazaar discovery declaration (the shape declareDiscoveryExtension() of @x402/extensions/bazaar builds for a
 * GET route): how to call the resource and what a paid answer looks like, with a JSON Schema for both.
 */
export function bazaarFor(invoice, routeTemplate = '/x402/invoices/:id') {
  const withId = routeTemplate.includes(':id')
  const example = {status: 'PAID', receipt: {id: invoice.id, asset: invoice.asset, amount: invoice.amount, payTo: invoice.payTo, txHash: '0'.repeat(64), payerFeeMicroCcd: '0'}}
  return {
    ...(withId ? {routeTemplate} : {}),
    info: {input: {type: 'http', method: 'GET', ...(withId ? {pathParams: {id: invoice.id}} : {})}, output: {type: 'json', example}},
    schema: {
      $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object',
      properties: {
        input: {type: 'object', properties: {type: {type: 'string', const: 'http'}, method: {type: 'string', enum: ['GET', 'HEAD', 'DELETE']},
          ...(withId ? {pathParams: {type: 'object', properties: {id: {type: 'string', pattern: '^DP-[0-9a-f-]{36}$'}}, required: ['id']}} : {})},
          required: ['type', 'method'], additionalProperties: false},
        output: {type: 'object', properties: {type: {type: 'string'}, example: {type: 'object', properties: {status: {type: 'string', enum: ['PAID']},
          receipt: {type: 'object', properties: {id: {type: 'string'}, asset: {type: 'string'}, amount: {type: 'string'}, payTo: {type: 'string'}, txHash: {type: 'string'}, payerFeeMicroCcd: {type: 'string'}}, required: ['id', 'amount', 'payTo', 'txHash']}},
          required: ['status', 'receipt']}}, required: ['type']}
      },
      required: ['input']
    }
  }
}

/** The accepted requirements in a payment must equal what the server offers for this invoice. */
export function sameRequirements(a, b) {
  const keys = ['scheme', 'network', 'amount', 'asset', 'payTo']
  return !!a && keys.every(k => String(a[k]) === String(b[k])) && a.extra?.feePayer === b.extra?.feePayer && a.extra?.invoiceId === b.extra?.invoiceId
}

// ---- Payer side --------------------------------------------------------------------------------
/**
 * Build and sender-sign a V1 sponsored transfer for `requirements`.
 * Token decimals for PLT payments come from the chain (`tokenDecimals`), never from the server.
 */
export async function createPaymentPayload(requirements, {chain, sender, signer, resource, tokenDecimals}) {
  const feePayer = requirements.extra?.feePayer
  if (!feePayer) throw Error('requirements.extra.feePayer is required')
  if (!/^\d+$/.test(requirements.amount)) throw Error('Invalid amount')
  if (feePayer === sender) throw Error('The sponsor must not be the payer')
  const nonce = await (chain.reserveNonce ?? chain.nextNonce)(sender)
  const metadata = {
    sender: AccountAddress.fromBase58(sender),
    nonce: SequenceNumber.create(nonce),
    expiry: TransactionExpiry.fromEpochSeconds(nowSeconds() + Math.min(requirements.maxTimeoutSeconds, 600) - 5)
  }
  const isCcd = !requirements.asset || requirements.asset.toUpperCase() === 'CCD'
  let builder
  if (isCcd) {
    builder = Transaction.transfer({toAddress: AccountAddress.fromBase58(requirements.payTo), amount: CcdAmount.fromMicroCcd(BigInt(requirements.amount))})
  } else {
    const decimals = await tokenDecimals(requirements.asset)
    builder = Transaction.tokenUpdate({
      tokenId: TokenId.fromString(requirements.asset),
      operations: Cbor.encode([{[TokenOperationType.Transfer]: {
        amount: TokenAmount.create(BigInt(requirements.amount), decimals),
        recipient: CborAccountAddress.fromAccountAddress(AccountAddress.fromBase58(requirements.payTo)),
        memo: undefined
      }}])
    })
  }
  const signable = builder.addMetadata(metadata).addSponsor(AccountAddress.fromBase58(feePayer)).build()
  const signed = await Transaction.sign(signable, signer)
  return {x402Version: X402_VERSION, resource, accepted: requirements, payload: {signedTransaction: jsonSafe(Transaction.toJSON(signed))}}
}

/** Full client: GET -> 402 -> sign -> GET with PAYMENT-SIGNATURE -> receipt. Used by the CLI. */
export async function payX402(url, wallet, {fetchImpl = fetch, log = () => {}, mandate = null, headers = {}, init = {}} = {}) {
  const first = await fetchImpl(url, init)
  log({step: 'challenge', status: first.status})
  if (first.status !== 402) throw Error(`Expected HTTP 402, got ${first.status}: ${(await first.text()).slice(0, 300)}`)
  const required = decodePaymentRequiredHeader(first.headers.get('PAYMENT-REQUIRED'))
  const requirements = required.accepts.find(r => r.scheme === 'exact' && r.network === TESTNET.caip2)
  if (!requirements) throw Error('No Concordium exact requirements offered')
  if (mandate) {
    // Payer-side guard: the seller's terms are checked against the spend mandate before anything is signed.
    const verdict = await mandate(requirements)
    log({step: 'mandate', ok: verdict.ok, code: verdict.code, checks: verdict.checks})
    if (!verdict.ok) return {status: 0, refusedBeforeSigning: true, mandate: verdict, requirements, body: null, paymentResponse: null}
  }
  const payload = await createPaymentPayload(requirements, {...wallet, resource: required.resource})
  log({step: 'signed', sender: wallet.sender, sponsor: requirements.extra.feePayer})
  const second = await fetchImpl(url, {...init, headers: {...(init.headers ?? {}), ...headers, 'PAYMENT-SIGNATURE': encodePaymentSignatureHeader(payload)}})
  const text = await second.text()
  let body
  try { body = JSON.parse(text) } catch { body = text.slice(0, 4000) }
  const response = second.headers.get('PAYMENT-RESPONSE')
  return {status: second.status, body, requirements, paymentResponse: response ? decodePaymentResponseHeader(response) : null}
}

// ---- Facilitator side -----------------------------------------------------------------------------
export function createFacilitatorSigner({address, signer, chain, network = TESTNET.caip2, tokenDecimals = pltDecimals}) {
  return {
    getAddress: () => address,
    getNetwork: () => network,
    getAccountInfo: a => chain.accountInfo(a),
    async addSponsorSignature(tx) {
      const sponsored = await Transaction.sponsor(Transaction.signableFromJSON(tx), signer)
      return Transaction.toJSON(sponsored)
    },
    async submitTransaction(signedTxJSON) {
      return chain.submit(Transaction.finalize(Transaction.signableFromJSON(signedTxJSON)))
    },
    async waitForFinalization(txHash, timeoutMs) {
      const s = await chain.waitFinal(txHash, timeoutMs)
      if (s.outcome !== 'success') throw Error(`Transaction ${txHash} rejected on chain: ${s.rejectReason ?? s.outcome}`)
      const pltTransfer = s.recipient ? null : await pltTransferFromNode(chain, txHash)
      return {txHash, status: 'finalized', sender: s.sender ?? '', recipient: s.recipient ?? pltTransfer?.recipient,
        amount: s.amount ?? pltTransfer?.amount, asset: pltTransfer?.asset ?? 'CCD', block: s.block}
    },
    async getTokenBalance(address, tokenId) {
      const info = await chain.accountInfo(address)
      const entry = (info.accountTokens ?? []).find(t => (t.id?.value ?? String(t.id)) === tokenId)
      return entry ? BigInt(entry.state.balance.value) : undefined
    },
    getTokenDecimals: tokenId => tokenDecimals(tokenId)
  }
}

export async function pltTransferFromNode(chain, txHash) {
  try {
    const { TransactionHash } = await import('@concordium/web-sdk')
    const item = await chain.grpc().getBlockItemStatus(TransactionHash.fromHexString(txHash))
    const ev = item?.outcome?.summary?.events?.find(e => e.tag === 'TokenTransfer')
    return ev ? {recipient: ev.to?.address?.address, amount: ev.amount?.value?.toString(), asset: ev.tokenId?.value} : null
  } catch { return null }
}

export function createFacilitator(signerConfig) {
  const signer = createFacilitatorSigner(signerConfig)
  const scheme = new FacilitatorScheme({signer, requireFinalization: true, finalizationTimeoutMs: 90000, maxExpiryOffsetSeconds: 600})
  return {
    scheme, signer, feePayer: signerConfig.address,
    supported: () => ({kinds: [{x402Version: X402_VERSION, scheme: 'exact', network: TESTNET.caip2, extra: {feePayer: signerConfig.address}}], extensions: [], signers: {[TESTNET.caip2]: [signerConfig.address]}}),
    verify: (payload, requirements) => scheme.verify(payload, requirements),
    settle: (payload, requirements) => scheme.settle(payload, requirements)
  }
}

// ---- Protocol-Level Tokens ------------------------------------------------------------------------
/** Token metadata straight from the chain via the wallet-proxy (decimals, pause and list state). */
export async function pltInfo(tokenId, walletProxy = TESTNET.walletProxy) {
  if (!/^[A-Za-z0-9.%-]{1,128}$/.test(tokenId)) throw Error('Invalid token id')
  const info = await fetchJson(`${walletProxy}/v0/plt/tokenInfo/${encodeURIComponent(tokenId)}`)
  const state = info.tokenState
  return {tokenId: info.tokenId, decimals: state.decimals, name: state.moduleState?.name ?? null,
    paused: !!state.moduleState?.paused, allowList: !!state.moduleState?.allowList, denyList: !!state.moduleState?.denyList,
    governance: state.moduleState?.governanceAccount?.address ?? null, metadataUrl: state.moduleState?.metadata?.url ?? null}
}
export const pltDecimals = async tokenId => (await pltInfo(tokenId)).decimals
export async function listPlts(walletProxy = TESTNET.walletProxy) {
  const list = await fetchJson(`${walletProxy}/v0/plt/tokens`)
  return list.map(t => ({tokenId: t.tokenId, decimals: t.tokenState?.decimals, name: t.tokenState?.moduleState?.name ?? null, paused: !!t.tokenState?.moduleState?.paused}))
}
