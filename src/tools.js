// MCP tool definitions shared by the remote HTTP endpoint (/mcp) and the stdio server.
import { z } from 'zod'

const badge = z.string().min(10).max(60).describe('CIS-8004 badge token address (Base58), e.g. JyP9YR7FtcBfA9LCHLQHU')
const invoiceId = z.string().regex(/^DP-[0-9a-f-]{36}$/)

export const TOOLS = [
  ['verify_merchant', 'Resolve a Concordium CIS-8004 badge live (hosted Agent Registry MCP), re-hash its agent card, and for DalloPay check the CIS-8 links of its Base/Solana payout keys.', {badge}, (api, a) => api.verifyMerchant(a.badge)],
  ['check_cross_chain_wallet', 'CIS-8 owner_of_key: is this Base (uncompressed secp256k1) or Solana (ed25519) public key registered to the owner of the given badge?', {chain: z.enum(['base', 'solana']), public_key_hex: z.string(), badge: badge.optional()}, (api, a) => api.crossChain({chain: a.chain, publicKey: a.public_key_hex, badge: a.badge})],
  ['create_invoice', 'Create an x402 invoice payable to the badge owner after the pre-flight guard passes. amount is CCD (e.g. "0.01") or, for a PLT asset, integer smallest units. Optional pay_to is checked against the badge and blocked on mismatch.', {badge: badge.optional(), amount: z.string(), asset: z.string().optional(), description: z.string().max(140).optional(), pay_to: z.string().optional(), zk_session: z.string().optional()}, (api, a) => api.createInvoice({badge: a.badge, amount: a.amount, asset: a.asset, description: a.description, payTo: a.pay_to, zkSession: a.zk_session})],
  ['get_invoice', 'Read an invoice and, once paid, its sponsored-transaction receipt with the CCDExplorer link.', {invoice_id: invoiceId}, (api, a) => api.getInvoice(a.invoice_id)],
  ['get_payment_requirements', 'Return the x402 PaymentRequirements (HTTP 402 challenge) for an invoice, after the pre-flight guard.', {invoice_id: invoiceId}, async (api, a) => { const r = await api.x402(a.invoice_id, null, ''); return {httpStatus: r.status, ...(await r.json())} }],
  ['get_audit_log', 'Hash-chained audit log (EU AI Act Art. 12 record keeping) with chain verification and on-chain anchors.', {limit: z.number().int().min(1).max(500).optional()}, (api, a) => api.auditLog({limit: a.limit ?? 50})],
  ['verify_audit_anchor', 'Read a RegisterData anchor from Concordium and recompute the audit head and Merkle root it commits to.', {tx_hash: z.string().regex(/^[0-9a-fA-F]{64}$/)}, (api, a) => api.verifyAnchor(a.tx_hash)],
  ['list_plt_tokens', 'List Protocol-Level Tokens on Concordium testnet with decimals and pause state.', {}, api => api.plts()],
  ['transaction_status', 'Finalization status of a Concordium testnet transaction, read through the wallet-proxy.', {tx_hash: z.string().regex(/^[0-9a-fA-F]{64}$/)}, (api, a) => api.tx(a.tx_hash)],
  ['check_x402_seller', 'Run the Pre-flight Guard of DalloPay’s buyer agent against any live x402 seller URL (check only, never pays): x402 v2 402 answer, the CIS-8004 agent named in the seller’s card, its Active badge and anchored card hash, the card bound to the seller’s origin, payTo = the agent’s on-chain wallet, and the spend mandate.', {url: z.string().url(), method: z.enum(['GET', 'POST']).optional(), body: z.string().max(2000).optional()}, (api, a) => api.checkSeller({url: a.url, method: a.method, body: a.body})],
  ['get_payment_receipt', 'A paid invoice’s receipt signed with ML-DSA-65 (FIPS 204, post-quantum) and Ed25519, re-checked against the chain and the RegisterData audit anchor that covers it.', {invoice_id: invoiceId}, (api, a) => api.receipt(a.invoice_id)],
  ['settle_cross_chain', 'Identity-gated cross-chain settlement of a paid invoice: re-checks the Concordium payment, both CIS-8004 badges, the buyer’s Verify & Access age proof and the CIS-8 binding, then pays the merchant’s CIS-8-bound Solana devnet / Base Sepolia wallet and returns a post-quantum signed receipt.', {invoice_id: invoiceId}, (api, a) => api.settle({invoiceId: a.invoice_id})],
  ['verify_settlement', 'Re-read a cross-chain settlement from Concordium, Solana devnet and Base Sepolia, and verify its ML-DSA-65 + Ed25519 signatures.', {settlement_id: z.string().regex(/^(DS|DP)-[0-9a-f-]{36}$/)}, (api, a) => api.verifySettlement(a.settlement_id)],
  ['service_status', 'Network, facilitator fee payer, registry contracts and the current audit head.', {}, api => api.status()]
]

export function registerTools(server, api) {
  for (const [name, description, inputSchema, run] of TOOLS) {
    server.registerTool(name, {description, inputSchema}, async args => {
      try { return {content: [{type: 'text', text: JSON.stringify(await run(api, args ?? {}), (k, v) => typeof v === 'bigint' ? v.toString() : v)}]} }
      catch (error) { return {isError: true, content: [{type: 'text', text: error.message}]} }
    })
  }
}
