# Encode resubmission (December 2026)

## 1. URLs

- Live demo: https://dallopay-concordium-agent.nanna5934.workers.dev
- Remote MCP (Streamable HTTP, POST): https://dallopay-concordium-agent.nanna5934.workers.dev/mcp
- Agent card: https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/agent-card.json
- Code: https://github.com/Xx1132/dallopay-concordium-agent
- Demo video (2 min 20 s, recorded from the live demo): https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/demo-video.mp4
- Pitch deck (6 slides): https://dallopay-concordium-agent.nanna5934.workers.dev/deck · PDF: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/pitch-deck.pdf
- Screenshots of the live demo: https://github.com/Xx1132/dallopay-concordium-agent/tree/main/docs/screenshots

## 2. Concordium testnet transactions

Deployed Worker:
- x402 payment, V1 sponsored (payer fee 0): https://ccdexplorer.io/testnet/transaction/3b068e1ed058d886f47f8f969fcb255a0a5a046dcba86faa3e40db93f3109f60
- Audit-log anchor (RegisterData): https://ccdexplorer.io/testnet/transaction/bbbb787217f186649cbd6de6b207c504ab1d1a6e72a9da471d0c4e583e05a251
- Verify & Access request anchor: https://ccdexplorer.io/testnet/transaction/cdee138ad50867f58a91e0239d532e5512f56fba0b7ac045aab12cc73949f882
- Verify & Access audit-record anchor: https://ccdexplorer.io/testnet/transaction/bf1c13ab6ea59ff367dcad0781eaef6fd5ef29b24c1094bacdfee28b595a4ec3
- Verify & Access from the demo page's demo identity (proof built in the Worker): https://ccdexplorer.io/testnet/transaction/712e94e55e256258663ca409f4193f315cc0f802e7d08e1674854611d5166ff8
- x402 payment where both agents checked each other's badge (buyer #1981 ↔ seller #1776): https://ccdexplorer.io/testnet/transaction/6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e
- Buyer agent registered as CIS-8004 agent #1981, card re-anchored: https://ccdexplorer.io/testnet/transaction/b5690b69fe660b434b3afa07ebaa8ce47a83406f97d4c4b0764011e3931e26bc · https://ccdexplorer.io/testnet/transaction/a5ccc2f134e82057f6149ef0f7885945fb13d5dd4162ef68893852fac9ea46fc
- Payment from a wallet with the invoice id as memo, picked up by the demo page (screenshot 06): https://ccdexplorer.io/testnet/transaction/168b2c1438163896a35aa8893d0ff8db0472c1e6ad248ca0e910135b9817dcb9
- PLT x402 payment from the demo page, 0.25 EUDemo: https://ccdexplorer.io/testnet/transaction/4901d7889d24d4c4aba7622634c7f9ac5f48f8e4fb732d309644c799ed8386c6
- x402 payment from the demo page, 0.01 CCD (screenshot 01): https://ccdexplorer.io/testnet/transaction/0fab39e0e4c0f6db02fcd74a58a46b9b80411e965843bec23286036c292afbbe
- Verify & Access from the demo page, request / audit record (screenshot 03): https://ccdexplorer.io/testnet/transaction/e0d7cc3e6f735cd24729c18f0c12be014849c18cb013705646f015cfab9c4ab7 · https://ccdexplorer.io/testnet/transaction/bf3527efc0e13bcddf43213d871ee82af365bba0955f2e56b110fd6cd9aa9f76
- Audit anchor re-verified on the demo page (screenshot 04): https://ccdexplorer.io/testnet/transaction/b36275c73adfd2217f9513716f68ff2e9d05f3322420df1729d5a641b63e2259
- PLT x402 payment, 0.5 EUDemo, sponsored tokenUpdate (payer fee 0): https://ccdexplorer.io/testnet/transaction/08b72311a9924b4fd29237325f9a8f9352d9f61b075ae6fa81db48c9fa65f8c9
- Kill-switch drill, audit anchor covering halt / refusal / resume: https://ccdexplorer.io/testnet/transaction/ff074da90b9c22782cab573eafd775b6d44c1fac1473987c0583b27426ee7cda
- Badge #1776 re-anchored to the deployed agent card (setAgentURI): https://ccdexplorer.io/testnet/transaction/d4ef4d3ee919e81fe22d76901602294452fc54488ea50bca84986fb6c3194bf0

Same code, run locally against testnet:
- x402 payment 1: https://ccdexplorer.io/testnet/transaction/f25c57379f4f18434f4e0f7e538bebe195090ae4db4ccc49538cd82b67990a21
- x402 payment 2 (from the demo page): https://ccdexplorer.io/testnet/transaction/aac432a1014082c0e8019f1db101b219dc776b3dac9a05e81f2e0ff3d1fea34b
- First PLT x402 payment, 0.25 EUDemo: https://ccdexplorer.io/testnet/transaction/0bc5bdf2519d906a29e7e08c2e1efff74be697e211fcca21012bd1886f88b9f4
- EUDemo allow list after an EU-nationality Web3 ID proof (Concordium's testnet allowlist service), A and B: https://ccdexplorer.io/testnet/transaction/31f7f733a9004a68a029119eb51ea0762e4b3241c203e9074b7cc81360b0e32d · https://ccdexplorer.io/testnet/transaction/c6871ad06e7597d9e4e036bb235f35dd12c3709348037eae1947a83daca796e2
- DalloPay's buyer agent paying another team's x402 seller (PayOnce check_payee), mandate checked before signing: https://ccdexplorer.io/testnet/transaction/f2d22e065033340af76d1aac98ea60f9b72d7b4f93c1546554f4aa82fddf0d7a
- Audit anchors: https://ccdexplorer.io/testnet/transaction/76791921e55c4484e43acab97f66e0767c0558f6745ffab4c0b4cf1fa7c7d4cc · https://ccdexplorer.io/testnet/transaction/711da4b9395f7df87080d2f63cc1881d58006df87353e96c298d530e486aa409
- CIS-8 registerExternalKey, Base key: https://ccdexplorer.io/testnet/transaction/d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec
- CIS-8 registerExternalKey, Solana key: https://ccdexplorer.io/testnet/transaction/af61780b8ae146fb3c3820515c5c9b69f6c0c160fc86a45f621bb8fa256e6ced
- Verify & Access request / audit anchors: https://ccdexplorer.io/testnet/transaction/9da28ad39ea48eb0afdf431f5a16922321a1821508686d2bb4aec9f3cef01742 · https://ccdexplorer.io/testnet/transaction/7c137e1808e17b51d2095acdbdd19232b6e28df07cbfe95c2f0bbe10f61c8d1d

Agent #1776 registration and card anchor (December 5): https://ccdexplorer.io/testnet/transaction/ff1e93450c99dee66850c8cda1ac836e7574cc7a510983d44a1926371e8eca8c · https://ccdexplorer.io/testnet/transaction/cc6090f1a6b0e70702f0baf50138692bd1ee7cd803aae4c7f83503d5ed5de779

## 3. Tests and implementation

`npm test`: 50 tests, 50 pass (offline; real ed25519 signatures and the official `@x402/concordium`
facilitator rules; only the network is replaced). They include an attack bench (tampered amount,
swapped recipient, forged signature, self-payment, underpayment, PLT paid in CCD, foreign sponsor,
expired invoice, raced double payment, reused signature), the buyer's spend mandate and the kill
switch; each attack asserts that nothing reached the chain. CI runs them on every push and runs a
GET-only check of the deployed agent every 6 hours (card hash vs on-chain anchor, official
badge-check, audit chain, x402 and MCP endpoints). The deployed URLs above answer HTTP 200
(`/`, `/deck`, `/health`, `/api/status`, `/.well-known/agent-card.json`, `/facilitator/supported`, `POST /mcp`).
On December 8, 2026 (KST) a Playwright run on the deployed page clicked every section: badge check,
CIS-8 `owner_of_key`, the four guard refusals (403 each), the x402 payment in CCD and in EUDemo (HTTP
200, payer fee 0), the signature replay (402, nothing submitted), the demo-identity ZK proof
(verified, audit record anchored), the audit chain and an anchor re-verification (match), PLT list
and MCP `tools/list`. All 10 MCP tools were also called over `POST /mcp`.

## 4. Concordium components

- x402 (`@x402/concordium`, scheme `exact`, HTTP 402 v2 headers)
- Sponsored transactions (AccountTransactionV1, sponsor signature)
- Agent Registry: CIS-8004 badge `<12802,0>`, hosted Registry MCP, indexer
- CIS-8 External Key Registry `<12801,0>` (`registerExternalKey`, `owner_of_key`)
- Concordium ID / Verify & Access (VerificationRequestV1, VerifiablePresentationV1, audit record anchor)
- RegisterData (audit-log anchoring)
- Protocol-Level Tokens (EUDemo: allow-listed through an EU-nationality Web3 ID proof, paid over x402 as a sponsored `tokenUpdate`, node `TokenTransfer` event cross-checked)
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
RegisterData after each settlement and can be re-verified from the chain. Invoices can also be paid
in a Protocol-Level Token (EUDemo on testnet) through the same sponsored path. On the buying side,
DalloPay's agent checks a seller's x402 terms against a spend mandate (network, asset, per-purchase
and daily caps, sponsored fee) before it signs, and it has paid another team's x402 agent this way. Agents check each other: DalloPay's buyer agent has
its own badge (#1981), the seller verifies it before settlement (an invoice can require it), and the
buyer looks up the seller's badge before signing.
An operator kill switch stops every money-moving path at once, and the stop itself is in the
anchored audit log. Anyone can also pay an invoice from their own Concordium wallet: a transfer with
the invoice id as memo is found on chain and checked before the invoice is marked paid. Judges can run all of it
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
