# Encode resubmission (December 2026)

## 1. URLs

- Live demo: https://dallopay-concordium-agent.nanna5934.workers.dev
- Remote MCP (Streamable HTTP, POST): https://dallopay-concordium-agent.nanna5934.workers.dev/mcp
- Agent card: https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/agent-card.json
- Code: https://github.com/Xx1132/dallopay-concordium-agent

## 2. Concordium testnet transactions

Deployed Worker:
- x402 payment, V1 sponsored (payer fee 0): https://ccdexplorer.io/testnet/transaction/3b068e1ed058d886f47f8f969fcb255a0a5a046dcba86faa3e40db93f3109f60
- Audit-log anchor (RegisterData): https://ccdexplorer.io/testnet/transaction/bbbb787217f186649cbd6de6b207c504ab1d1a6e72a9da471d0c4e583e05a251
- Verify & Access request anchor: https://ccdexplorer.io/testnet/transaction/cdee138ad50867f58a91e0239d532e5512f56fba0b7ac045aab12cc73949f882
- Verify & Access audit-record anchor: https://ccdexplorer.io/testnet/transaction/bf1c13ab6ea59ff367dcad0781eaef6fd5ef29b24c1094bacdfee28b595a4ec3
- Verify & Access from the demo page's demo identity (proof built in the Worker): https://ccdexplorer.io/testnet/transaction/712e94e55e256258663ca409f4193f315cc0f802e7d08e1674854611d5166ff8

Same code, run locally against testnet:
- x402 payment 1: https://ccdexplorer.io/testnet/transaction/f25c57379f4f18434f4e0f7e538bebe195090ae4db4ccc49538cd82b67990a21
- x402 payment 2 (from the demo page): https://ccdexplorer.io/testnet/transaction/aac432a1014082c0e8019f1db101b219dc776b3dac9a05e81f2e0ff3d1fea34b
- Audit anchors: https://ccdexplorer.io/testnet/transaction/76791921e55c4484e43acab97f66e0767c0558f6745ffab4c0b4cf1fa7c7d4cc · https://ccdexplorer.io/testnet/transaction/711da4b9395f7df87080d2f63cc1881d58006df87353e96c298d530e486aa409
- CIS-8 registerExternalKey, Base key: https://ccdexplorer.io/testnet/transaction/d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec
- CIS-8 registerExternalKey, Solana key: https://ccdexplorer.io/testnet/transaction/af61780b8ae146fb3c3820515c5c9b69f6c0c160fc86a45f621bb8fa256e6ced
- Verify & Access request / audit anchors: https://ccdexplorer.io/testnet/transaction/9da28ad39ea48eb0afdf431f5a16922321a1821508686d2bb4aec9f3cef01742 · https://ccdexplorer.io/testnet/transaction/7c137e1808e17b51d2095acdbdd19232b6e28df07cbfe95c2f0bbe10f61c8d1d

Agent #1776 registration and card anchor (December 5): https://ccdexplorer.io/testnet/transaction/ff1e93450c99dee66850c8cda1ac836e7574cc7a510983d44a1926371e8eca8c · https://ccdexplorer.io/testnet/transaction/cc6090f1a6b0e70702f0baf50138692bd1ee7cd803aae4c7f83503d5ed5de779

## 3. Tests and implementation

`npm test`: 26 tests, 26 pass (offline; real ed25519 signatures and the official `@x402/concordium`
facilitator rules; only the network is replaced). The deployed URLs above answer HTTP 200
(`/`, `/health`, `/api/status`, `/.well-known/agent-card.json`, `/facilitator/supported`, `POST /mcp`).

## 4. Concordium components

- x402 (`@x402/concordium`, scheme `exact`, HTTP 402 v2 headers)
- Sponsored transactions (AccountTransactionV1, sponsor signature)
- Agent Registry: CIS-8004 badge `<12802,0>`, hosted Registry MCP, indexer
- CIS-8 External Key Registry `<12801,0>` (`registerExternalKey`, `owner_of_key`)
- Concordium ID / Verify & Access (VerificationRequestV1, VerifiablePresentationV1, audit record anchor)
- RegisterData (audit-log anchoring)
- Protocol-Level Tokens (live token info and balances; sponsored `tokenUpdate` path tested offline; no PLT payment on chain yet: testnet PLTs are issued by the Concordium team on request)
- Concordium Web SDK, gRPC / gRPC-web node API, wallet-proxy

## 5. Submission Details (Description)

DalloPay Trusted Payment Agent lets AI agents pay and get paid on Concordium without trusting a
merchant blindly. A payer agent asks for a resource and receives an HTTP 402 challenge. It signs a
Concordium V1 transaction as sender only; DalloPay's facilitator verifies it with the official
x402 Concordium rules, adds its sponsor signature and submits it, so the payer pays exactly the
invoice amount and 0 CCD in fees. Before any transaction exists, a Pre-flight Guard checks the
merchant's CIS-8004 badge live through Concordium's hosted Agent Registry MCP (official registry,
Active status, agent-card SHA-256 equal to the on-chain hash), that the payTo address is the badge
owner, and that the invoice is open and unexpired; failures return 403/400/409. DalloPay already
settles stablecoins on Base and Solana, so its Base and Solana payout keys are registered in the
CIS-8 External Key Registry under the badge owner and checked with owner_of_key. Invoices of 100
CCD or more require a Concordium ID zero-knowledge proof of age 18+ (Verify & Access), anchored on
chain without storing personal data. Every invoice, refusal, payment and proof is written to a
SHA-256 hash-chained audit log (EU AI Act Article 12), whose head and Merkle root are anchored with
RegisterData after each settlement and can be re-verified from the chain. Judges can run all of it
in the browser at the live demo; agents use the remote MCP endpoint or the A2A agent card. All
transactions are on Concordium testnet with test CCD.

## 6. Path to Mainnet

1. Add a mainnet network profile (genesis, CIS-8004 and CIS-8 addresses, hosted registry) that is
   pinned and checked against the node at start, as testnet is today.
2. Run the facilitator from a funded DalloPay treasury account with per-merchant fee budgets, rate
   limits and alerts; move the sponsor key into an HSM/KMS.
3. Onboard merchants with mainnet identities, badges and CIS-8 registrations for their real Base and
   Solana payout wallets; DalloPay refuses settlement to any external wallet without an active
   CIS-8 link to the badge owner.
4. Settle in PLT stablecoins through the same sponsored tokenUpdate path.
5. Use the Concordium ID app for holders and per-merchant Verify & Access policies (age, residence).
6. Keep the audit log in durable storage with retention rules, anchored on a schedule and after
   each settlement.
