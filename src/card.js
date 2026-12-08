// A2A Agent Card served at /.well-known/agent-card.json. The bytes are deterministic for a given
// public URL, so the card's SHA-256 can be anchored in CIS-8004 with setAgentURI and re-checked.
import { TESTNET, DALLOPAY, BUYER, BUYER_2 } from './config.js'
import { badgeOf } from './registry.js'

const chain = TESTNET.caip2

export function agentCardObject(publicUrl) {
  return {
    name: 'DalloPay Trusted Payment Agent',
    version: '1.0.0',
    description: 'x402 payments on Concordium with V1 sponsored transactions (payer pays 0 CCD in fees), a pre-flight guard on CIS-8004 badges and CIS-8 cross-chain payout keys, Concordium ID zero-knowledge gates, and an on-chain anchored audit trail.',
    url: publicUrl,
    provider: {organization: 'DalloPay', url: DALLOPAY.website},
    documentationUrl: 'https://github.com/Xx1132/dallopay-concordium-agent',
    preferredTransport: 'JSONRPC',
    additionalInterfaces: [{transport: 'MCP/streamable-http', url: publicUrl + '/mcp'}],
    capabilities: {
      streaming: false,
      extensions: [
        {
          uri: 'https://docs.concordium.com/a2a-extensions/concordium-badge/v1',
          description: 'Verified by Concordium badge — on-chain agent identity in a CIS-8004 registry',
          required: false,
          params: {
            tokenAddress: `${chain}/cis-2:${DALLOPAY.badge}`,
            owner: {account: `${chain}:${DALLOPAY.merchantAccount}`},
            agentWallet: `${chain}:${DALLOPAY.merchantAccount}`,
            contracts: {cis8004: `${chain}:12802.0`, cis8: `${chain}:12801.0`},
            verify: 'Resolve tokenAddress via CIS-8004 agent_of; confirm owner + status=Active + card SHA-256 == metadata_hash.',
            verification: {
              service: 'Concordium Agent Registry',
              verifyUrl: `${TESTNET.registryRest}/badge-check/${DALLOPAY.badge}`,
              mcp: TESTNET.registryMcp,
              docs: 'https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html'
            }
          }
        },
        {
          uri: 'https://x402.org/schemes/exact/concordium',
          description: 'HTTP 402 payments, scheme exact, Concordium V1 sponsored transactions; facilitator pays the fee',
          required: false,
          params: {network: chain, assets: ['CCD', 'PLT'], resource: publicUrl + '/x402/invoices/{invoiceId}', facilitator: publicUrl + '/facilitator', headers: ['PAYMENT-REQUIRED', 'PAYMENT-SIGNATURE', 'PAYMENT-RESPONSE']}
        }
      ]
    },
    skills: [
      {id: 'verify-merchant', name: 'Verify merchant', description: 'Resolve a CIS-8004 badge, re-hash its agent card and check CIS-8 links of payout keys.', tags: ['identity', 'cis-8004', 'cis-8']},
      {id: 'x402-invoice', name: 'x402 invoice', description: 'Issue an invoice payable over HTTP 402 with a sponsored V1 transfer of CCD or a PLT.', tags: ['payments', 'x402', 'sponsored-transactions', 'plt']},
      {id: 'preflight-guard', name: 'Pre-flight guard', description: 'Block payments to inactive badges, mismatched payTo addresses, expired or reused invoices.', tags: ['safety']},
      {id: 'zk-gate', name: 'Concordium ID gate', description: 'Require a zero-knowledge proof (18+) via Verify & Access before high-value invoices.', tags: ['identity', 'zero-knowledge']},
      {id: 'audit-trail', name: 'Audit trail', description: 'Hash-chained event log with Merkle root anchored on Concordium via RegisterData.', tags: ['compliance', 'eu-ai-act']}
    ],
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json'],
    registrations: [{agentId: DALLOPAY.agentId, agentRegistry: `${chain}:12802.0`}]
  }
}

/** Card of DalloPay's buyer agent, served at /.well-known/buyer-agent-card.json and anchored by its own badge. */
export function buyerCardObject(publicUrl, buyer = BUYER) {
  const badge = buyer.agentId == null ? null : badgeOf(buyer.agentId)
  return {
    name: 'DalloPay Buyer Agent',
    version: '1.0.0',
    description: 'Pays x402 resources on Concordium as sender only (fee sponsored by the seller), within a spend mandate checked before signing, after looking up the seller’s CIS-8004 badge. Sellers can check this badge in return.',
    url: publicUrl,
    provider: {organization: 'DalloPay', url: DALLOPAY.website},
    documentationUrl: 'https://github.com/Xx1132/dallopay-concordium-agent',
    capabilities: {
      streaming: false,
      extensions: badge ? [{
        uri: 'https://docs.concordium.com/a2a-extensions/concordium-badge/v1',
        description: 'Verified by Concordium badge — on-chain agent identity in a CIS-8004 registry',
        required: false,
        params: {
          tokenAddress: `${chain}/cis-2:${badge}`,
          owner: {account: `${chain}:${buyer.account}`},
          agentWallet: `${chain}:${buyer.account}`,
          contracts: {cis8004: `${chain}:12802.0`, cis8: `${chain}:12801.0`},
          verify: 'Resolve tokenAddress via CIS-8004 agent_of; confirm owner + status=Active + card SHA-256 == metadata_hash.',
          verification: {service: 'Concordium Agent Registry', verifyUrl: `${TESTNET.registryRest}/badge-check/${badge}`, mcp: TESTNET.registryMcp,
            docs: 'https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html'}
        }
      }] : []
    },
    skills: [
      {id: 'x402-buyer', name: 'x402 buyer', description: 'Pay a Concordium x402 resource within a spend mandate (network, asset, per-purchase and daily caps, sponsored fee only).', tags: ['payments', 'x402']},
      {id: 'seller-check', name: 'Seller check', description: 'Look up the seller’s CIS-8004 badge before signing.', tags: ['identity', 'cis-8004']}
    ],
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json'],
    registrations: buyer.agentId == null ? [] : [{agentId: buyer.agentId, agentRegistry: `${chain}:12802.0`}]
  }
}
export const buyerCard = publicUrl => JSON.stringify(buyerCardObject(publicUrl), null, 2) + '\n'
/** Card of the second buyer agent (separate identity), served at /.well-known/buyer-agent-2-card.json. */
export const buyerCard2 = publicUrl => JSON.stringify({...buyerCardObject(publicUrl, BUYER_2), name: 'DalloPay Buyer Agent 2 (separate identity)'}, null, 2) + '\n'

/**
 * Card of the kill-switch canary: a test seller registered only so its owner can revoke it on chain and
 * show what stops. It names no agent id, so the same bytes serve a re-armed canary.
 */
/**
 * The agent card a judge's own wallet pins in CIS-8004 from the live demo: one card per account, always the same
 * bytes, so the SHA-256 the wallet registers stays equal to what this URL serves. It claims nothing for DalloPay.
 */
export const judgeCard = (publicUrl, account) => JSON.stringify({
  name: 'Test agent pinned from the DalloPay live demo',
  description: 'A test agent card registered by the owner of ' + account + ' with their own Concordium wallet, to see CIS-8004 hash pinning work. Not a DalloPay agent; it sells nothing.',
  url: publicUrl + '/agents/judge/' + account + '/agent-card.json',
  owner: account,
  network: 'Concordium testnet',
  createdWith: publicUrl
}, null, 2)

export const canaryCard = publicUrl => JSON.stringify({
  name: 'DalloPay Kill-Switch Canary (test seller)',
  version: '1.0.0',
  description: 'A test seller on Concordium testnet. It is paid and settled once while its CIS-8004 badge is Active, then its owner revokes the badge on chain to show that invoices, x402 payments and Base/Solana settlement stop. Not a merchant.',
  url: publicUrl,
  provider: {organization: 'DalloPay', url: DALLOPAY.website},
  documentationUrl: 'https://github.com/Xx1132/dallopay-concordium-agent',
  capabilities: {streaming: false, extensions: []},
  skills: [{id: 'kill-switch-canary', name: 'Kill-switch canary', description: 'Exists to be revoked: GET /api/kill-switch shows what the revocation stopped.', tags: ['demo', 'cis-8004']}],
  defaultInputModes: ['application/json'],
  defaultOutputModes: ['application/json']
}, null, 2) + '\n'

export const agentCard = publicUrl => JSON.stringify(agentCardObject(publicUrl), null, 2) + '\n'
