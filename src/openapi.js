// OpenAPI 3.1 description of the public HTTP API, served at /openapi.json. The test suite checks that
// every path listed here is routed by src/app.js, so the document cannot drift into fiction.
const json = (description, schema = {type: 'object'}) => ({description, content: {'application/json': {schema}}})
const err = description => json(description, {$ref: '#/components/schemas/Error'})
const param = (name, where, description, schema = {type: 'string'}, required = true) => ({name, in: where, description, required, schema})
const INVOICE = param('id', 'path', 'Invoice id', {type: 'string', pattern: '^DP-[0-9a-f-]{36}$'})
const TX = param('tx', 'path', 'Concordium transaction hash', {type: 'string', pattern: '^[0-9a-f]{64}$'})
const body = (schema, description) => ({required: true, description, content: {'application/json': {schema}}})
const op = (tag, summary, extra = {}) => ({tags: [tag], summary, ...extra})

export function openapi(publicUrl) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'DalloPay Trusted Payment Agent', version: '0.2.0',
      summary: 'x402 payments on Concordium with identity checks before the money moves.',
      description: 'Everything here runs on test networks: Concordium testnet, Base Sepolia and Solana devnet. Payments use HTTP 402 (x402 v2, scheme `exact`) with V1 sponsored transactions; the seller and buyer are checked against the CIS-8004 Agent Registry; every decision is written to a hash-chained audit log that is anchored on chain with RegisterData. Admin routes (operator token) are not listed.',
      'x-guidance': 'Use this service to charge for a resource on Concordium testnet with identity checks, or to check another x402 seller before paying it. To sell: POST /api/invoices, then send the buyer the invoice x402Url; GET on it answers HTTP 402 with x402 v2 requirements (scheme exact, payer fee 0 CCD, the facilitator sponsors). To check a seller without paying: POST /api/guard/check {url}. To prove a payment later: GET /api/audit/merkle-proof?id=<invoice id>. Test networks only; nothing here moves mainnet value.',
      contact: {name: 'DalloPay', url: 'https://github.com/Xx1132/dallopay-concordium-agent'}
    },
    servers: [{url: publicUrl, description: 'Live demo (testnet)'}],
    externalDocs: {description: 'Repository, threat model and mainnet plan', url: 'https://github.com/Xx1132/dallopay-concordium-agent'},
    tags: [
      {name: 'x402', description: 'Invoices and the HTTP 402 payment flow'}, {name: 'identity', description: 'CIS-8004 badges, CIS-8 keys, Concordium ID'},
      {name: 'guard', description: 'Read-only checks of any x402 seller (the same code as the x402-guard CLI)'}, {name: 'settlement', description: 'Identity-gated cross-chain settlement'},
      {name: 'audit', description: 'Hash-chained log, on-chain anchors, Merkle inclusion proofs, evidence export'}, {name: 'attestation', description: 'ML-DSA-65 + Ed25519 receipts and keys'},
      {name: 'ops', description: 'Health, status and demo helpers'}
    ],
    paths: {
      '/api/invoices': {
        post: op('x402', 'Create an invoice (the Pre-flight Guard runs first)', {requestBody: body({$ref: '#/components/schemas/InvoiceRequest'}), responses: {201: json('Invoice and guard verdict', {type: 'object', properties: {invoice: {$ref: '#/components/schemas/Invoice'}, guard: {$ref: '#/components/schemas/Verdict'}, audit: {type: 'integer'}}}),
          400: err('Invalid amount or expired'), 403: err('Guard refusal: badge, card hash, payTo or missing identity proof'), 429: err('Rate limited'), 503: err('Agent halted by its operator')}}),
        get: op('x402', 'The 25 most recent invoices', {responses: {200: json('Invoices', {type: 'array', items: {$ref: '#/components/schemas/Invoice'}})}})
      },
      '/api/invoices/{id}': {get: op('x402', 'One invoice', {parameters: [INVOICE], responses: {200: json('Invoice', {$ref: '#/components/schemas/Invoice'}), 404: err('Unknown invoice')}})},
      '/api/invoices/{id}/direct': {post: op('x402', 'Settle a CCD invoice with a transfer the payer sent itself (memo = invoice id)', {parameters: [INVOICE], requestBody: body({type: 'object', properties: {txHash: {type: 'string', description: 'Optional: otherwise the payee’s latest transactions are searched'}}}),
        responses: {200: json('PAID with receipt, or WAITING'), 409: err('`tx_already_used` (with `paymentError: payment_replayed`) or `direct_payment_mismatch` (with the payment error code)')}})},
      '/x402/invoices/{id}': {get: op('x402', 'The paid resource: 402 challenge, then payment', {
        description: 'Without `PAYMENT-SIGNATURE`: HTTP 402 with a `PAYMENT-REQUIRED` header (base64 JSON, x402 v2). With it: either a signed V1 sponsored transaction (`payload.signedTransaction`), which the facilitator verifies, sponsors and submits, or the hash of a transfer the payer already sent (`payload.transactionHash`). A refused payment is HTTP 402 again, with `error` set to one of the payment error codes.',
        parameters: [INVOICE, param('PAYMENT-SIGNATURE', 'header', 'base64 JSON x402 payment payload', {type: 'string'}, false)],
        responses: {200: {description: 'Paid', headers: {'PAYMENT-RESPONSE': {schema: {type: 'string'}, description: 'base64 JSON: success, transaction, network, payer'}}, content: {'application/json': {schema: {type: 'object', properties: {status: {const: 'PAID'}, receipt: {$ref: '#/components/schemas/Invoice'}}}}}},
          402: {description: 'Payment required, or payment refused', headers: {'PAYMENT-REQUIRED': {schema: {type: 'string'}, description: 'base64 JSON: x402Version 2, resource, accepts[], error'}}, content: {'application/json': {schema: {$ref: '#/components/schemas/PaymentRequired'}}}},
          403: err('Guard refusal (for example a revoked seller badge, or a buyer badge the invoice requires)'), 409: err('Invoice not open'), 503: err('Agent halted')}})},
      '/x402/pay': {get: op('x402', 'A standing paid resource (0.01 test CCD): always answers 402; any of our invoices can be paid here', {
        description: 'The URL to give an x402 client or checker. Without PAYMENT-SIGNATURE: 402 for the current standing invoice, with resource.url = this URL and a Bazaar discovery declaration. With it: the payment is routed by accepted.extra.invoiceId.',
        parameters: [param('PAYMENT-SIGNATURE', 'header', 'base64 JSON x402 payment payload', {type: 'string'}, false)], responses: {200: json('Paid'), 400: err('No invoice id in the payment'), 402: {description: 'Payment required', content: {'application/json': {schema: {$ref: '#/components/schemas/PaymentRequired'}}}}}})},
      '/.well-known/concordium-proof.json': {get: op('identity', 'Seller proof (x402 Doctor format): a Web3 ID presentation from the payTo account’s own credential, bound to this origin and payTo', {responses: {200: json('concordium-x402-seller-proof v1')}})},
      '/api/x402-doctor': {get: op('identity', 'x402 Doctor’s Concordium seller check of /x402/pay, as received (asked at most every 30 minutes)', {parameters: [param('refresh', 'query', '1 to ask again (at most once a minute)', {enum: ['1']}, false)], responses: {200: json('verdict, proof, facts, the full answer, how to reproduce')}})},
      '/badge/x402-doctor.svg': {get: op('identity', 'The same verdict as an SVG badge for a README', {responses: {200: {description: 'SVG', content: {'image/svg+xml': {schema: {type: 'string'}}}}}})},
      '/api/wallet/pin-plan': {get: op('identity', 'What your Concordium wallet will sign to pin a card hash in CIS-8004 (register, or setAgentURI on the test agent you pinned before)', {parameters: [param('account', 'query', 'Your Concordium account')], responses: {200: json('Plan: entrypoint, parameters, card URL, SHA-256'), 400: err('Not an account address')}})},
      '/api/wallet/pin-result': {get: op('identity', 'After the wallet sent it: finalized, sent by your account, and the registry holds the card hash (checked by x402-guard)', {parameters: [param('account', 'query', 'Your Concordium account'), param('tx', 'query', 'The transaction hash')], responses: {200: json('waiting | indexing | refused | pinned, with the checks')}})},
      '/agents/judge/{account}/agent-card.json': {get: op('identity', 'The test agent card served for one account; its bytes never change', {parameters: [param('account', 'path', 'Concordium account')], responses: {200: json('Agent card')}})},
      '/facilitator/supported': {get: op('x402', 'x402 facilitator: supported kinds and the fee payer', {responses: {200: json('Supported kinds')}})},
      '/facilitator/verify': {post: op('x402', 'x402 facilitator: verify a payment for an invoice this service issued', {requestBody: body({$ref: '#/components/schemas/FacilitatorRequest'}), responses: {200: json('isValid, invalidReason, payer'), 400: err('Not requirements this service issued')}})},
      '/facilitator/settle': {post: op('x402', 'x402 facilitator: sponsor, submit and finalize', {requestBody: body({$ref: '#/components/schemas/FacilitatorRequest'}), responses: {200: json('success, transaction, network, payer'), 402: err('Refused: a payment error code in errorReason')}})},
      '/api/plt': {get: op('x402', 'Protocol-Level Tokens on testnet, read from chain', {responses: {200: json('Tokens', {type: 'array'})}})},
      '/api/plt/{tokenId}': {get: op('x402', 'One PLT: decimals, pause and list state', {parameters: [param('tokenId', 'path', 'Token id, e.g. EUDemo')], responses: {200: json('Token')}})},

      '/api/badge/{badge}': {get: op('identity', 'Resolve a CIS-8004 badge live: registry record, card re-hashed, CIS-8 payout keys', {parameters: [param('badge', 'path', 'Badge token address (Base58Check)')], responses: {200: json('Badge record with checks'), 403: err('Badge is not from the official registry')}})},
      '/api/cis8': {get: op('identity', 'CIS-8 owner_of_key for an external payout key', {parameters: [param('chain', 'query', 'base or solana'), param('key', 'query', 'Public key hex'), param('badge', 'query', 'Badge (default: DalloPay #1776)', {type: 'string'}, false)], responses: {200: json('Link verdict')}})},
      '/api/zk/request': {post: op('identity', 'Concordium ID: create a Verify & Access request (age ≥ 18), anchored on chain', {requestBody: body({type: 'object', properties: {purpose: {type: 'string'}}}), responses: {201: json('Session and request'), 429: err('Rate limited')}})},
      '/api/zk/verify': {post: op('identity', 'Concordium ID: verify a zero-knowledge presentation; only an audit hash is kept', {requestBody: body({type: 'object', required: ['sessionId', 'presentation'], properties: {sessionId: {type: 'string'}, presentation: {type: 'object'}}}), responses: {200: json('Verified, with the audit anchor'), 403: err('Proof invalid')}})},
      '/api/zk/{session}': {get: op('identity', 'State of a verification session', {parameters: [param('session', 'path', 'Session id', {type: 'string', pattern: '^[0-9a-f]{32}$'})], responses: {200: json('Session')}})},
      '/.well-known/agent-card.json': {get: op('identity', 'The seller’s A2A agent card. Its bytes hash to the metadata hash stored on chain for badge #1776', {responses: {200: json('Agent card')}})},
      '/.well-known/buyer-agent-2-card.json': {get: op('identity', 'The buyer agent’s card (badge #2008)', {responses: {200: json('Agent card')}})},

      '/api/guard/check': {post: op('guard', 'Run x402-guard on any x402 endpoint (read-only; never pays)', {
        description: 'HTTP 402 with x402 v2, the agent card at the seller’s origin, its CIS-8004 badge on Concordium testnet or mainnet, SHA-256 of the card bytes against the on-chain metadata hash, and each payment option’s payTo against what the registry vouches for.',
        requestBody: body({type: 'object', required: ['url'], properties: {url: {type: 'string', format: 'uri'}, method: {enum: ['GET', 'POST']}, body: {type: 'string'}, maxAmount: {type: 'string'}}}), responses: {200: json('Guard result', {$ref: '#/components/schemas/GuardResult'}), 400: err('Not a public https URL'), 429: err('Rate limited')}})},
      '/api/guard/card': {get: op('guard', 'The one-byte card check: served card bytes against the on-chain metadata hash', {parameters: [param('agent', 'query', 'CIS-8004 agent id', {type: 'integer'}), param('network', 'query', 'testnet (default) or mainnet', {enum: ['testnet', 'mainnet']}, false)], responses: {200: json('Guard result', {$ref: '#/components/schemas/GuardResult'})}})},
      '/api/interop/check': {post: op('guard', 'Would DalloPay’s buyer agent sign for this seller? Its guard plus its spend mandate (check only)', {requestBody: body({type: 'object', required: ['url'], properties: {url: {type: 'string', format: 'uri'}, method: {enum: ['GET', 'POST']}, body: {type: 'string'}}}), responses: {200: json('Verdict with checks')}})},
      '/api/interop/runs': {get: op('guard', 'Recorded runs: other teams’ sellers, and a production service on Concordium mainnet', {responses: {200: json('Recorded runs')}})},

      '/api/settlements': {
        post: op('settlement', 'Settle a paid invoice on Base Sepolia and Solana devnet, after five identity gates', {requestBody: body({type: 'object', required: ['invoiceId'], properties: {invoiceId: {type: 'string'}, chains: {type: 'array', items: {enum: ['base', 'solana']}}}}), responses: {201: json('Settlement receipt, signed'), 403: err('A gate failed; nothing was sent'), 503: err('Agent halted')}}),
        get: op('settlement', 'Recent settlements', {responses: {200: json('Settlements', {type: 'array'})}})
      },
      '/api/settlements/gates/{id}': {get: op('settlement', 'The five gates for an invoice, checked now', {parameters: [INVOICE], responses: {200: json('Gates')}})},
      '/api/settlements/{settlement}': {get: op('settlement', 'One settlement receipt', {parameters: [param('settlement', 'path', 'DS-… settlement id or DP-… invoice id')], responses: {200: json('Receipt')}})},
      '/api/settlements/{settlement}/verify': {get: op('settlement', 'Re-read both legs from their chains and check the signatures', {parameters: [param('settlement', 'path', 'DS-… or DP-…')], responses: {200: json('Verification')}})},
      '/api/kill-switch': {get: op('settlement', 'Badge kill switch: the test seller’s registry state and the refusals that follow a revoke', {responses: {200: json('State and evidence')}})},
      '/api/kill-switch/run': {post: op('settlement', 'Repeat the refused calls against the revoked test seller', {responses: {200: json('Refusals, live')}})},

      '/api/audit': {get: op('audit', 'The log, re-verified: entries, head, Merkle root, recent anchors', {parameters: [param('after', 'query', 'Entries after this sequence number', {type: 'integer'}, false), param('limit', 'query', 'At most 1000', {type: 'integer'}, false)], responses: {200: json('Audit log')}})},
      '/api/audit/anchor': {post: op('audit', 'Anchor the current head and Merkle root with RegisterData (rate limited)', {responses: {200: json('Anchor'), 429: err('Rate limited')}})},
      '/api/audit/anchors/{tx}': {get: op('audit', 'Verify one anchor: bytes on chain, recomputed log prefix, post-quantum signature', {parameters: [TX], responses: {200: json('Anchor verification')}})},
      '/api/audit/merkle-proof': {get: op('audit', 'Merkle inclusion proof of one entry or receipt against an on-chain anchor', {
        description: 'Returns the entry, its sibling path and the anchor. A third party recomputes the leaf (SHA-256 of the entry’s canonical JSON), folds the path (SHA-256(0x01 || left || right)) and compares the result with the root in the RegisterData bytes read from the chain. `scripts/verify-proof.mjs` and the demo page do exactly that.',
        parameters: [param('id', 'query', 'Audit sequence number, DP-… invoice id, DS-… settlement id, entry hash or transaction hash')], responses: {200: json('Inclusion proof', {$ref: '#/components/schemas/MerkleProof'}), 404: err('No audit entry for this id')}})},
      '/api/audit/export': {get: op('audit', 'EU AI Act Art. 12 evidence bundle: log, anchors, signatures, keys, signed manifest', {parameters: [param('download', 'query', '0 to view inline', {enum: ['0']}, false)], responses: {200: json('Evidence bundle')}})},
      '/api/tx/{tx}': {get: op('audit', 'Wallet-proxy status of a Concordium transaction', {parameters: [TX], responses: {200: json('Transaction status')}})},

      '/api/receipts/{id}': {get: op('attestation', 'A payment receipt with its ML-DSA-65 + Ed25519 attestation, re-checked against chain and anchor', {parameters: [INVOICE], responses: {200: json('Receipt and verification'), 409: err('Not paid yet')}})},
      '/.well-known/attestation-keys.json': {get: op('attestation', 'Public attestation keys and their on-chain anchor', {responses: {200: json('Keys')}})},
      '/api/attest/verify': {post: op('attestation', 'Verify an attestation against the served keys', {requestBody: body({type: 'object', required: ['statement', 'signatures']}), responses: {200: json('mldsa65, ed25519, verified')}})},
      '/api/attest/key-anchor': {get: op('attestation', 'Re-read the key anchor from chain and compare it with the served keys', {responses: {200: json('Key anchor check')}})},

      '/api/health': {get: op('ops', 'Live health: the agent’s badge, the Concordium node, the cross-chain relay path', {responses: {200: json('Health')}})},
      '/api/status': {get: op('ops', 'Service status: network, accounts, registries, audit head, last anchor', {responses: {200: json('Status')}})},
      '/health': {get: op('ops', 'Liveness', {responses: {200: json('ok')}})},
      '/api/demo/payer/sign': {post: op('ops', 'Demo buyer agent: sign (as sender only) for an invoice of this service, within fixed limits', {requestBody: body({type: 'object', required: ['invoiceId'], properties: {invoiceId: {type: 'string'}}}), responses: {200: json('PAYMENT-SIGNATURE header value'), 400: err('Over the demo limit'), 429: err('Rate limited')}})},
      '/api/demo/replay': {post: op('ops', 'Replay attack demo: three attempts on a fresh invoice, each refused with HTTP 402', {responses: {200: json('Attempts and refusals'), 409: err('No settled payment to replay yet')}})},
      '/mcp': {post: op('ops', 'Remote MCP (Streamable HTTP, JSON-RPC): the same operations as tools for agents', {requestBody: body({type: 'object'}), responses: {200: json('JSON-RPC response')}})},
      '/openapi.json': {get: op('ops', 'This document', {responses: {200: json('OpenAPI 3.1')}})}
    },
    components: {schemas: {
      Error: {type: 'object', required: ['error'], properties: {error: {type: 'string', description: 'Machine-readable code'}, message: {type: 'string'}, checks: {type: 'array', items: {$ref: '#/components/schemas/Check'}}, audit: {type: 'integer', description: 'Audit log sequence number of this refusal'}}},
      Check: {type: 'object', required: ['id', 'pass'], properties: {id: {type: 'string'}, label: {type: 'string'}, pass: {type: 'boolean'}, detail: {type: ['string', 'null']}}},
      Verdict: {type: 'object', properties: {ok: {type: 'boolean'}, code: {type: ['string', 'null']}, checks: {type: 'array', items: {$ref: '#/components/schemas/Check'}}}},
      InvoiceRequest: {type: 'object', required: ['amount'], properties: {amount: {type: 'string', description: 'CCD as a decimal string ("0.01"), or PLT smallest units as an integer string'}, asset: {type: 'string', default: 'CCD', description: 'CCD or a PLT token id'},
        badge: {type: 'string', description: 'Seller badge (default: DalloPay #1776)'}, description: {type: 'string', maxLength: 140}, payTo: {type: 'string', description: 'Must be the badge owner or its agent wallet'}, zkSession: {type: 'string'}, requireBuyerBadge: {type: 'boolean'}}},
      Invoice: {type: 'object', properties: {id: {type: 'string'}, badge: {type: 'string'}, tokenId: {type: 'integer'}, payTo: {type: 'string'}, amount: {type: 'string', description: 'Smallest unit, integer string'}, asset: {type: 'string'}, decimals: {type: 'integer'},
        status: {enum: ['OPEN', 'SETTLING', 'PAID']}, created: {type: 'integer'}, expires: {type: 'integer'}, payer: {type: ['string', 'null']}, txHash: {type: ['string', 'null']}, x402Url: {type: 'string'}, explorer: {type: ['string', 'null']}}},
      PaymentRequired: {type: 'object', properties: {x402Version: {const: 2}, error: {type: 'string', description: 'When a payment was refused: one of PaymentError, or a facilitator reason'}, message: {type: ['string', 'null']},
        resource: {type: 'object'}, accepts: {type: 'array', items: {$ref: '#/components/schemas/PaymentRequirements'}}, checks: {type: 'array', items: {$ref: '#/components/schemas/Check'}}, settledInvoice: {type: 'string'}, audit: {type: 'integer'}}},
      PaymentRequirements: {type: 'object', properties: {scheme: {const: 'exact'}, network: {type: 'string', description: 'CAIP-2, ccd:4221332d34e1694168c2a0c0b3fd0f27 on testnet'}, amount: {type: 'string'}, asset: {type: 'string'}, payTo: {type: 'string'}, maxTimeoutSeconds: {type: 'integer'},
        extra: {type: 'object', properties: {feePayer: {type: 'string'}, invoiceId: {type: 'string'}, badge: {type: 'string'}, agentId: {type: 'integer'}}}}},
      PaymentError: {enum: ['payment_replayed', 'payment_wrong_recipient', 'payment_insufficient_amount', 'payment_amount_mismatch', 'payment_wrong_asset', 'payment_wrong_sender', 'payment_wrong_invoice', 'payment_not_finalized', 'payment_failed_on_chain', 'payment_proof_malformed'],
        description: 'HTTP 402 error codes of the strict payment-proof checks (src/proof.js)'},
      FacilitatorRequest: {type: 'object', required: ['paymentPayload', 'paymentRequirements'], properties: {paymentPayload: {type: 'object'}, paymentRequirements: {$ref: '#/components/schemas/PaymentRequirements'}}},
      GuardResult: {type: 'object', properties: {verdict: {enum: ['PASS', 'FAIL']}, code: {type: ['string', 'null']}, reason: {type: ['string', 'null']}, agent: {type: ['object', 'null']}, card: {type: 'object'}, options: {type: 'array'}, payable: {type: 'array'},
        warnings: {type: 'array', items: {type: 'string'}}, checks: {type: 'array', items: {$ref: '#/components/schemas/Check'}}}},
      MerkleProof: {type: 'object', properties: {type: {const: 'dallopay.merkle-inclusion-proof.v1'}, anchored: {type: 'boolean'}, entry: {type: 'object', description: 'The audit entry: seq, ts, type, data, prev, hash'}, leaf: {type: 'string'}, leafIndex: {type: 'integer'}, treeSize: {type: 'integer'},
        path: {type: 'array', items: {type: 'object', properties: {position: {enum: ['left', 'right']}, hash: {type: 'string'}}}}, root: {type: 'string'},
        anchor: {type: 'object', properties: {txHash: {type: 'string'}, explorer: {type: 'string'}, registerDataHex: {type: 'string'}, chainRead: {type: 'string'}}}, receipt: {type: ['object', 'null']}}}
    }}
  }
}
