// A2A Agent Card served at /.well-known/agent-card.json. The bytes are deterministic for a given
// public URL, so the card's SHA-256 can be anchored in CIS-8004 with setAgentURI and re-checked.
import { TESTNET, DALLOPAY } from './config.js'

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

export const agentCard = publicUrl => JSON.stringify(agentCardObject(publicUrl), null, 2) + '\n'
