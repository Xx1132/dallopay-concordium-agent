// Network constants for Concordium Testnet. Every value here is checked against a live
// service at runtime (genesis via the node, contracts via the hosted registry MCP).
export const TESTNET = Object.freeze({
  name: 'testnet',
  genesis: '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796',
  caip2: 'ccd:4221332d34e1694168c2a0c0b3fd0f27',
  cis8004: {index: 12802n, subindex: 0n, text: '12802,0'},
  cis8: {index: 12801n, subindex: 0n, text: '12801,0'},
  grpcWeb: {url: 'https://grpc.testnet.concordium.com', port: 20000},
  grpc: {host: 'grpc.testnet.concordium.com', port: 20000},
  walletProxy: 'https://wallet-proxy.testnet.concordium.com',
  registryMcp: 'https://agent-registry-mcp.concordium.com/mcp',
  registryRest: 'https://agent-registry-mcp.concordium.com/v1',
  indexer: 'https://agent-registry-indexer.concordium.com',
  explorer: 'https://ccdexplorer.io/testnet'
})

// DalloPay's registered merchant agent (#1776, registered and re-anchored on December 5, 2026).
export const DALLOPAY = Object.freeze({
  badge: 'JyP9YR7FtcBfA9LCHLQHU',
  agentId: 1776,
  merchantAccount: '3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe',
  website: 'https://dallopay.com'
})

// DalloPay's buyer agent (the demo payer B). Its own CIS-8004 badge lets sellers check it too.
// agentId is null until the registration below is on chain; the card is served either way.
export const BUYER = Object.freeze({
  account: '4BMJMoLjEJYSQWx45176iYrGiRYqrGwnpsd4pJvo47jo8kpq7F',
  agentId: 1981
})

// The buyer the live demo pays with since December 8, 2026: account D, created from a second, separate
// testnet identity (its own seed phrase and Test IDP identity object), so buyer and seller no longer
// share an identity. Its Verify & Access proofs come from that identity. agentId is null until registered.
export const BUYER_2 = Object.freeze({
  account: '36FGWWTNPzYMUPpvXpNCPaSU3NBqkvFUcdSe5P4ZvQC34tfesz',
  agentId: 2008
})

export const LIMITS = Object.freeze({
  invoiceTtlSeconds: 900,          // an invoice can be paid for 15 minutes
  x402TimeoutSeconds: 300,         // maxTimeoutSeconds in PaymentRequirements (<= 600 facilitator cap)
  highValueMicroCcd: 100_000_000n, // invoices at or above 100 CCD need a Concordium ID (ZK) check
  demoMaxMicroCcd: 50_000n,        // the public demo button pays at most 0.05 test CCD
  demoPlt: Object.freeze({EUDemo: 1_000_000n}), // and at most 1 EUDemo (6 decimals), Concordium's testnet PLT
  demoPaymentsPerDay: 150,
  demoPaymentsPerIpPerHour: 20
})

export const txUrl = hash => `${TESTNET.explorer}/transaction/${hash}`
export const accountUrl = address => `${TESTNET.explorer}/account/${address}`

// The live agent card that badge #1776 anchors with setAgentURI. Any change to src/card.js changes
// these bytes and breaks the on-chain hash check, so the test suite pins the hash: re-anchor first.
export const ANCHORED_CARD = Object.freeze({
  publicUrl: 'https://dallopay-concordium-agent.nanna5934.workers.dev',
  uri: 'https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/agent-card.json',
  sha256: '0b56ad95da549e659ec1a8506ea9d9c79c9158934375cd584531e7eeaef2280f'
})

// Base Sepolia side of cross-chain settlement (scripts/base-setup.mjs, December 8, 2026): the treasury's
// ERC-4337 account and the DalloTestSettlementDollar token it alone can settle through. Both addresses
// follow from the treasury key and the contract bytecode (CREATE2); the test suite recomputes the token's.
export const BASE_SETTLEMENT = Object.freeze({
  treasuryAccount: '0xc48955ba94d9d926295ee1d8bef519dc89b477cb',
  token: '0x3b00e7e43ab26a6a6d3e1425dcc5a5f2fbdc428a',
  deployTx: '0x2cec3313961adea84fac55de3d1d9f4e3072c8b7dffcfc9b3c3b3f4f95ab9ce0'
})
