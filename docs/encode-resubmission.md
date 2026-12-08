# Encode resubmission (December 2026)

DalloPay Trusted Payment Agent: identity first, then the money moves. DalloPay runs stablecoin payments
at dallopay.com; this agent makes them safe for AI agents: DalloPay Merchant → Concordium ZK & Guard →
Cross-Chain Settlement. Everything below runs on test networks (Concordium testnet, Base Sepolia, Solana
devnet) with test tokens.

## 1. URLs

- Live demo: https://dallopay-concordium-agent.nanna5934.workers.dev
- Pitch deck (8 slides, one headline and one live screenshot each): https://dallopay-concordium-agent.nanna5934.workers.dev/deck · PDF: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/pitch-deck.pdf
- Demo video (1 min 51 s, recorded live on the page as it is deployed now, so every card title in the video is the title on the page; on screen a short title, ✓/✗ chips and one technical line per scene, the section shown as WHY → LIVE PROOF → OPEN SOURCE; narration explains the protocol steps, voiced with a Microsoft neural voice. 0:00–0:15 hook: dallopay.com, a live stablecoin payment service, and the two questions an agent payment must answer first: who gets paid, and can the payment be replayed. The payer screen shown is dallopay.com's demo mode (sample data). 0:15–1:14 live proof on testnet: one-click settlement with a 0 CCD sponsored fee and real Base Sepolia and Solana devnet transactions, three attacks refused with HTTP 402, a Merkle inclusion proof checked in the browser, x402 Doctor's seller check (badge and seller ZK proof verified). 1:14–1:51 open source: x402-guard from `npx` on a production service with a Concordium mainnet badge, the same guard as a GitHub Action in CI, the EU AI Act Article 12 evidence export; close on dallopay.com): https://drive.google.com/file/d/1usC88gUsNXpFpFUxsFARDMGuV9-LEJGz/view?usp=sharing · repo copy: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/demo-video.mp4
- The kill-switch flip recorded as it happened (90 s, the build before this one): https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/demo-video-v2.mp4
- First demo video (2 min 15 s, before the redesign and the cross-chain work): https://drive.google.com/file/d/1mVFY4ErosTGPyKLGWXy7Q4Xz9osXz4gf/view?usp=sharing
- Replay attack demo, as JSON: `curl -s -X POST https://dallopay-concordium-agent.nanna5934.workers.dev/api/demo/replay`
- Audit evidence bundle (EU AI Act Art. 12): https://dallopay-concordium-agent.nanna5934.workers.dev/api/audit/export
- Live health (badge, Concordium node, cross-chain relayer): https://dallopay-concordium-agent.nanna5934.workers.dev/api/health
- Mainnet go-live plan: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/MAINNET.md
- Threat model (attack, defense code, test): https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/THREAT_MODEL.md
- OpenAPI 3.1: https://dallopay-concordium-agent.nanna5934.workers.dev/openapi.json
- x402-guard, the open-source CLI / SDK / GitHub Action: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/packages/guard/README.md · one line: `npx github:Xx1132/dallopay-concordium-agent check <url>`
- Merkle inclusion proof of a receipt: https://dallopay-concordium-agent.nanna5934.workers.dev/api/audit/merkle-proof?id=DP-df8f0cc2-e6f1-4bc3-be8c-e105bcad3663
- Production interop record (x402 Doctor, Concordium mainnet agent #5120): https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/x402-doctor-interop.json
- x402 Doctor's live verdict on DalloPay (badge verified, seller ZK proof verified): https://dallopay-concordium-agent.nanna5934.workers.dev/api/x402-doctor · reproduce: `curl -s -X POST https://x402-doctor.fizzl.eu/api/v1/concordium/seller -H 'content-type: application/json' -d '{"url":"https://dallopay-concordium-agent.nanna5934.workers.dev/x402/pay"}'`
- Own-wallet flows (pay over x402, pin a card hash in CIS-8004), run on testnet: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/wallet-flows.json
- Kill-switch state and evidence, live: https://dallopay-concordium-agent.nanna5934.workers.dev/api/kill-switch
- Code: https://github.com/Xx1132/dallopay-concordium-agent
- Remote MCP (Streamable HTTP, POST, 14 tools): https://dallopay-concordium-agent.nanna5934.workers.dev/mcp
- Agent cards: seller https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/agent-card.json · buyer https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/buyer-agent-2-card.json
- Status: https://dallopay-concordium-agent.nanna5934.workers.dev/api/status
- Post-quantum attestation keys: https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/attestation-keys.json
- Ecosystem interop record: https://dallopay-concordium-agent.nanna5934.workers.dev/api/interop/runs
- Screenshots of the redesigned live demo: https://github.com/Xx1132/dallopay-concordium-agent/tree/main/docs/screenshots
- Verify everything in about 10 s, no install, no DalloPay code (Node 24+):
  `curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify.mjs | node --input-type=module -`

## 2. What is new in this resubmission

### 2.1 Cross-chain identity-gated settlement

One button on the live demo (`Run One-Click Settlement`, about 45 s) runs the whole chain, live:

1. The seller's CIS-8004 badge #1776 is resolved through Concordium's hosted Agent Registry, its card
   re-hashed, and its Base and Solana payout keys checked with CIS-8 `owner_of_key`.
2. Buyer agent #2008 proves age ≥ 18 with Concordium ID / Verify & Access (zero knowledge; request and
   result anchored on chain). The buyer's account and proof come from a second identity, separate from
   the seller's.
3. The buyer pays 0.25 EUDemo (a PLT) over x402 as a V1 sponsored transaction: payer fee 0 CCD. The
   invoice requires the buyer's badge.
4. Five gates are re-checked (payment final and exact, seller badge, buyer badge, ZK proof attached to
   the invoice, CIS-8 binding of each destination key). Any failure answers 403 and sends nothing.
5. The invoice is priced in USD: the median of public market sources at that moment, every source price
   recorded in the receipt.
6. **Base Sepolia:** a real transaction with no funds in the treasury. The treasury is an ERC-4337
   account (user operation built and signed by hand, gas sponsored by Base's public Sepolia paymaster)
   that calls our source-verified contract `DalloTestSettlementDollar.settle(merchant, amount, memo)`.
   The contract credits tDUSD (a test dollar with no value) to the CIS-8-bound address and refuses a
   second settlement of the same memo.
7. **Solana devnet:** a System transfer + SPL Memo from the treasury to the CIS-8-bound address, signed
   first (the receipt names the transaction id before broadcast), then submitted and read back.
8. Each memo is `dallopay:settle:v1:<receipt>:ccd:<Concordium tx>`. The receipt lists every gate, both
   badges, the ZK anchor, the quote and both legs, names the DalloPay production asset each leg stands
   for (`base:usdc`, `solana:sol`, read live from dallopay.com's public API), and is signed with
   ML-DSA-65 and Ed25519.

### 2.2 Ecosystem interop: 10 hackathon teams' sellers

DalloPay's buyer agent ran its Pre-flight Guard against 10 live x402 sellers from other teams before
it would sign: an x402 v2 `PAYMENT-REQUIRED`, the CIS-8004 agent named in the seller's own card, that
badge Active with its card hash on chain, the card bound to the seller's origin, and **payTo = that
agent's on-chain wallet**, then the spend mandate.

- **Paid (3):** Clear to Pay #1287 (0.01 CCD), MainsMarker #990 (0.5 CCD), Oracle Scout #1253 (2 CCD).
  Each seller sponsored the fee and delivered.
- **Refused before signing (6):** vet402 `/judge` and vet402 S3 (payTo is not the agent's wallet),
  PayOnce `check_payee` and APIX Verifier (no agent card at the seller's origin), Kira Verified (no
  x402 v2 header), ProxID (header is not x402 v2 JSON).
- **Passed our guard, not paid (1):** VeriFlow's seller asked for a buyer proof we do not present; no
  transaction.
- Anyone can run the guard on any seller URL from the demo's Interop tab or `POST /api/interop/check`
  (check only, never pays). In the other direction, VeriFlow's hosted guard checked our seller: six
  checks, all pass (`docs/proof/veriflow-checks-dallopay.json`).

### 2.3 Post-quantum signatures and 10-second self-verification

- Every audit anchor (its exact RegisterData bytes) and every payment and settlement receipt is signed
  with **ML-DSA-65 (FIPS 204)** and Ed25519. The key fingerprint is pinned on Concordium.
- `/api/audit/anchors/{tx}` and `/api/receipts/{invoiceId}` return the on-chain match together with
  both signature checks.
- `scripts/verify.mjs` is a zero-dependency verifier with no DalloPay code: Node's OpenSSL checks the
  signatures, and every chain fact is read from public endpoints (Concordium wallet-proxy, the official
  Agent Registry, Base Sepolia and Solana devnet RPC). One `curl | node` line, about 10 seconds.

### 2.4 Redesigned live demo

The page now reads as a product: a hero with the four results and one main action, then five tabs
(① One-Click Flow, ② Identity & Guard, ③ x402 & PLT, ④ Interop (10 Teams), ⑤ Audit & PQC Verify),
in DalloPay's own look. Every control still calls the same live APIs.

### 2.5 Badge kill switch across three chains

The red **Judge Kill-Switch Demo** button sits next to the main action. It shows a test seller with its own
CIS-8004 badge (#2012), separate from DalloPay's badge #1776:

1. While its badge was Active it was paid on Concordium (x402, 0.25 EUDemo, buyer #2008 with a ZK age
   proof) and settled on Base Sepolia and Solana devnet. A second payment was finalized but not settled.
2. Its owner revoked the badge with one CIS-8004 `revoke` transaction. No DalloPay server was told.
3. Six seconds after that transaction was finalized, this agent refused a new invoice
   (`403 guard_badge_active`), refused the x402 offer of an invoice issued before the revoke, and refused
   to settle the second payment on Base and on Solana (`403 settlement_gate_seller_badge`). Nothing was
   signed. Every refusal is in the audit log.

The button repeats those calls live on every click. The agent re-reads the registry before every invoice,
payment and settlement leg, so the badge owner holds the switch, not DalloPay.

### 2.6 Anti-replay x402 paywall and strict on-chain checks

One payment proof settles one invoice. A ledger (`payment_proofs`, primary key) records the transaction
hash of every payment that settled an invoice and the signed sender nonce of every sponsored payment.

- A reused proof is refused from the ledger, without a chain read: **`402 payment_replayed`**, naming the
  invoice it already settled.
- A signed payment is decoded and compared with the invoice before the facilitator or the sponsor sees
  it: recipient (**`402 payment_wrong_recipient`**), asset, and the amount as an exact integer
  (**`402 payment_insufficient_amount`**, or `payment_amount_mismatch` when it is more).
- A transfer the payer sent itself can be presented by hash; it is read once from the wallet-proxy and
  sender, recipient, amount and memo are compared.
- Every refusal carries a `PAYMENT-REQUIRED` header with the same code and is written to the audit log.

**Run Replay Attack Demo** (tab ③) makes three real attempts on a fresh invoice: a transaction hash that
already settled another invoice, a transfer signed for one unit less, a transfer signed to another
account. Three HTTP 402, nothing sponsored or submitted, the invoice stays open.

### 2.7 One-click EU AI Act Art. 12 evidence export

`GET /api/audit/export` (the **Export Audit Evidence** button, tab ⑤) returns one JSON bundle: the whole
SHA-256 hash-chained log, every finalized `RegisterData` anchor (transaction hash, CCDExplorer link, the
registered bytes, its ML-DSA-65 + Ed25519 attestation), the latest anchor re-read from chain at export
time, the public keys with their key-anchor transaction, and a signed manifest over the exported entries.
`scripts/verify-audit.mjs` checks a downloaded bundle with Node's own crypto and the Concordium
wallet-proxy, no DalloPay code.

### 2.8 Live health strip and the mainnet plan

The header shows three live checks: `Agent #1776 Badge Valid`, `Testnet RPC`, `Cross-Chain Relayer`
(`GET /api/health`). `docs/MAINNET.md` lists what is verified on testnet, what testnet does not prove,
and what wallets, the fee sponsor and PLT still need before mainnet. It makes no mainnet claim.

### 2.9 x402-guard: an open-source CLI, SDK and GitHub Action

The buyer-side guard is now a standalone tool: one file with no dependencies
(`packages/guard/x402-guard.mjs`), a CLI (`npx github:Xx1132/dallopay-concordium-agent check <url>`, or
`curl … | node` with nothing installed), a library import, and a GitHub Action (`uses:
Xx1132/dallopay-concordium-agent@main`). It checks any x402 endpoint: HTTP 402 with x402 v2, the agent
card at the seller's origin, the CIS-8004 badge on Concordium testnet or mainnet, the SHA-256 of the card
bytes against the on-chain hash (one changed byte fails), and each `payTo` against what the registry
vouches for (the agent wallet, or the address of the key the badge binds in CIS-8). The live demo runs
the same file at `POST /api/guard/check`, and this repository's CI runs the action on itself.

### 2.10 Merkle inclusion proofs, checked by the reader

Audit entries are the leaves of a SHA-256 Merkle tree whose root every anchor registers on Concordium
with `RegisterData`. `GET /api/audit/merkle-proof?id=` returns one entry (for an invoice: its payment
receipt), its sibling path and the anchor. The demo page recomputes the leaf and the root with WebCrypto
and reads the anchor transaction from the Concordium wallet-proxy itself; `scripts/verify-proof.mjs` does
the same from a terminal with no DalloPay code.

### 2.11 Live interop with a production service, and the one-byte card check

x402-guard was run against x402 Doctor, a production x402 service whose agent badge (#5120) is in the
Concordium mainnet registry `<10082,0>`: PASS. Its card bytes hash to the on-chain value, and its Base
`payTo` is the address of the key its badge binds in CIS-8. In the other direction x402 Doctor's own free
checks of a live DalloPay invoice returned payee check pass and badge valid. Both directions are
read-only; nothing was paid and no mainnet transaction was sent. In our own CI, the bytes served at
`/.well-known/agent-card.json` must hash to the `metadata_hash` stored on chain for badge #1776, on every
push and every 6 hours.

### 2.12 Threat model, OpenAPI, README

`docs/THREAT_MODEL.md` lists each attack (replay, recipient swap, forged or revoked badge, expired
invoice and more) with the defending code and the test that proves it, and the limits that are not
defended today. `/openapi.json` describes the public API (OpenAPI 3.1, 43 paths; a test checks every
path is routed). The README was rewritten around the one-line CLI, the architecture, the threat model
and a plain testnet / mainnet table.

### 2.13 x402 Doctor: verified, including the seller's zero-knowledge proof

x402 Doctor's Concordium seller check (`POST https://x402-doctor.fizzl.eu/api/v1/concordium/seller`) on our
standing x402 resource `/x402/pay` answers `badge.verdict: "verified"` (agent #1776, every payTo
`verified-wallet`) and `proof.status: "verified"` with the facts adult, id-document-valid and
outside-embargo. The proof is a Web3 ID presentation served at `/.well-known/concordium-proof.json`, made
from the payTo account's own credential for the challenge
`sha256("concordium-x402-seller-proof:v1|testnet|<origin>|<payTo>")`, verified by Concordium's verifier and
revealing no attribute; the identity is a Concordium Test IDP identity. Every 402 now carries a Bazaar
discovery extension and the OpenAPI document has `info.x-guidance`, so x402 Doctor's quick check reports
0 failures and one warning (only test networks are offered). The Worker asks x402 Doctor at most every 30
minutes and shows the verdict in the page header and as an SVG badge in the README.

### 2.14 Your own Concordium wallet, one click

Next to the main button, **Connect Concordium Wallet** (Concordium Wallet for Web) lets a judge sign from
their own testnet account. **Pay 0.1 test CCD over x402**: the wallet sends a transfer with the invoice id
as memo; the transaction hash is presented at the same x402 URL as `PAYMENT-SIGNATURE` and checked on chain
before the 200. **Pin a card hash in CIS-8004**: the wallet calls `register` (or `setAgentURI` on the test
agent it pinned before) with the URL and SHA-256 of a card the agent serves for that account; x402-guard
then compares the bytes with the hash on chain. The page never sees a key. The server demo still needs no
wallet. Both flows were run on testnet from a second account of ours as a stand-in.

## 3. Transactions

x402 Doctor and own-wallet flows (December 8, 2026):

- Own-wallet payment over x402 (0.1 CCD, transfer with memo, then presented by hash; HTTP 200, 8 of 8 checks): https://ccdexplorer.io/testnet/transaction/7a117a85bc427bb7e2a23b2eb23b68f58cb489a400e9433df0d47f830e841430
- CIS-8004 `register` of test agent #2026 with the served card's SHA-256: https://ccdexplorer.io/testnet/transaction/d7e3125bbfe75524dc7f394e29227708d96d4523a11844b4f1eef690d9a94bf1
- `setAgentURI` on the same agent (re-pin): https://ccdexplorer.io/testnet/transaction/080546c273cf3504222a7eabc0ab6357933a0ebf41e261ba632446907f76b314
- x402 Doctor's seller check answer, and the seller proof file: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/x402-doctor-interop.json · https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/concordium-seller-proof.json

Anti-replay paywall and audit evidence (December 8, 2026, the run in the demo video):

- The payment the replay demo reuses (0.01 CCD from a wallet): https://ccdexplorer.io/testnet/transaction/47613796002382c003058a6b83aed5cf9bd8fe95712dc8bb54e69ffdd773043b
- The three refusals, audit entries #332 to #334: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/replay-attack.json
- The exported evidence bundle (336 entries, 50 anchors): https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/audit-evidence-bundle-seq336.json
- Its latest anchor (covers entries 1…328): https://ccdexplorer.io/testnet/transaction/eca27bc11cb74a60e6d8b95598a31364579424b66e5441ab5b59f12204120136

Identity-gated settlement run in the demo video (December 8, 2026):

- Verify & Access result for buyer #2008 (Concordium): https://ccdexplorer.io/testnet/transaction/bb50ec28f07f654ae664df69d02785d43c0491d629b6912ac176e5164aa6e400
- x402 payment, 0.25 EUDemo, payer fee 0 (Concordium): https://ccdexplorer.io/testnet/transaction/f1c8e62ae7d2bcfd363c5cf09ab3a2fca4451a5279a1e7f113be4bfaf5d7f742
- **Settlement on Base Sepolia** ($0.27118 at EUR/USD 1.08472 → 0.27118 tDUSD to the CIS-8-bound address): https://sepolia.basescan.org/tx/0x381d1eda9c5227f067d17a8b6f4858013b93033ad153edbc28a0c4fb729deaf6
- **Settlement on Solana devnet** (0.004542378 SOL to the CIS-8-bound address): https://explorer.solana.com/tx/2waugbircGaLWz8hAo6sy7zmiZgs7Nqick8VqEwCqAC67Tf8Ta6X7UyvUG8vjxP2iP1cm7uWVVFh8C1xfggoCgfr?cluster=devnet
- Its receipt: https://dallopay-concordium-agent.nanna5934.workers.dev/api/settlements/DS-ddb65b5c-d3a7-4498-adb2-cd14b5d2cc16

Badge kill switch (December 8, 2026):

- Test seller #2012 registered: https://ccdexplorer.io/testnet/transaction/aea312a12c16ea001b5ecfa9a093909ecdf2b89aceb9b6223fe6d7397583793c
- Paid while Active (Concordium): https://ccdexplorer.io/testnet/transaction/3d85437e1925a8f594d255c9b61673edd6cad30a1cc296dabced46c2af45a0af
- Settled while Active: Base Sepolia https://sepolia.basescan.org/tx/0x95357cc9c341a53d27f4d3ffb889b14efa4795b7c6425fac245d9d55e6fc03fa · Solana devnet https://explorer.solana.com/tx/4zqiVoptt4UQEgqFdtr18X3qx6vPfFwi5kdh5GXsXXWtEFGm3Uu2RyGor4m9WdgnKkFhSiMD6gc1kEinJ4MWQuM7?cluster=devnet
- Second payment, final before the revoke, never settled: https://ccdexplorer.io/testnet/transaction/92a66308932d60891b30a39342df0b8e385c07f7e9a8e3620e945758777cfc2d
- **The owner's revoke of badge #2012:** https://ccdexplorer.io/testnet/transaction/638bee989ac2ebdf0e6e1a8da37327c9d578856a6a7cfc6ea6d4b2ca2f93e43f
- The refusals that followed (snapshot): https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/kill-switch.json

An earlier identity-gated settlement run, the one in demo video v2 (December 8, 2026):

- Verify & Access result for buyer #2008 (Concordium): https://ccdexplorer.io/testnet/transaction/bfef3f0dfc7b2621623a7fc0c0fc98e6b0bc21bd42ee70f3f2dea7a82fc52e15
- x402 payment, 0.25 EUDemo, payer fee 0 (Concordium): https://ccdexplorer.io/testnet/transaction/4c0a067026f93865ce87299231b73d744a6220bba20d529afbb67ccbd94155bc
- **Settlement on Base Sepolia** ($0.2714525 at EUR/USD 1.08581 → 0.271452 tDUSD to the CIS-8-bound address): https://sepolia.basescan.org/tx/0x3bcd9ddf52ba408f841246b999279f4d67e1cfc170d96eed804703e9221120d8
- **Settlement on Solana devnet** (0.004566832 SOL to the CIS-8-bound address): https://explorer.solana.com/tx/nPNcc2QJ7UmCpCwS3KghzmpXq4uwDS1r8gJjNWHLiCYoW895EJQhEip39CMtMe7o6wUAafD6qiVVdfph4zgEzvr?cluster=devnet
- Its receipt (every gate true, both legs settled, signed ML-DSA-65 + Ed25519): https://dallopay-concordium-agent.nanna5934.workers.dev/api/settlements/DS-b486f6d5-4431-4e2a-8d10-0d16f1d62ed7

Cross-chain setup:

- Base Sepolia treasury account and `DalloTestSettlementDollar` token, one sponsored user operation: https://sepolia.basescan.org/tx/0x2cec3313961adea84fac55de3d1d9f4e3072c8b7dffcfc9b3c3b3f4f95ab9ce0 (source verified, exact match: https://sourcify.dev/server/v2/contract/84532/0x3b00e7e43ab26a6a6d3e1425dcc5a5f2fbdc428a)
- CIS-8 `registerExternalKey`, Base key and Solana key: https://ccdexplorer.io/testnet/transaction/d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec · https://ccdexplorer.io/testnet/transaction/af61780b8ae146fb3c3820515c5c9b69f6c0c160fc86a45f621bb8fa256e6ced

Ecosystem interop, paid by the buyer agent after its guard passed:

- Clear to Pay #1287: https://ccdexplorer.io/testnet/transaction/6b5f7841a95a8acebb9a9ffd76d4ce3679249d4c77360a419eb81a924d9a4447
- MainsMarker #990: https://ccdexplorer.io/testnet/transaction/65c58e26195e6399bea6b3d34c5c2d160ee7ee5cadfdc1bd5308ac48b32845bc
- Oracle Scout #1253: https://ccdexplorer.io/testnet/transaction/fef1723a32d0e2247e90bbe0eb89ac7fdac30bd09c23fb12c956712344642e79
- Full record of all 10 sellers: https://github.com/Xx1132/dallopay-concordium-agent/blob/main/docs/proof/ecosystem-interop.json

Post-quantum:

- ML-DSA-65 + Ed25519 attestation keys pinned on chain (RegisterData): https://ccdexplorer.io/testnet/transaction/ecd22d601ae361c59608fba5e0e6fce240827de64d35b72caafa58531d883b35
- An audit anchor signed with ML-DSA-65 and re-verified from chain: https://ccdexplorer.io/testnet/transaction/41bfe3e7bf0a30c0d5431f22bfa1722bb1a6ec4e8ae27effc5f2b76b54887926

Identity:

- Seller agent #1776: registration and card anchor https://ccdexplorer.io/testnet/transaction/ff1e93450c99dee66850c8cda1ac836e7574cc7a510983d44a1926371e8eca8c · https://ccdexplorer.io/testnet/transaction/d4ef4d3ee919e81fe22d76901602294452fc54488ea50bca84986fb6c3194bf0
- Buyer agent #2008, second identity: account creation, EUDemo allow list by its own EU-nationality proof, registration, card anchor https://ccdexplorer.io/testnet/transaction/31b317abbfb30edacf703effff12c7b081e5a3f8e8b53113922970c10141b70b · https://ccdexplorer.io/testnet/transaction/63418c1d10fb890a5f878168545709ee26123dd2b780432bd7ed338ce53fb217 · https://ccdexplorer.io/testnet/transaction/8d2871191adc731e75743c98f3e5dda2f882aec270406e992bb5af855dc5bb45 · https://ccdexplorer.io/testnet/transaction/2ef46b5dbce8f1cc38dfd543c8662c9fbf66417a9b5600d3f11eeb7a6d7a9ec0
- Buyer agent #1981 (the demo's buyer until December 8): https://ccdexplorer.io/testnet/transaction/b5690b69fe660b434b3afa07ebaa8ce47a83406f97d4c4b0764011e3931e26bc

Payments from the redesigned demo page (December 8, 2026):

- x402 payment, 0.01 CCD, payer fee 0: https://ccdexplorer.io/testnet/transaction/57f48172a467fed3d3ae95cb2b75290568c51d6471c0d67ec131f2a114f9620e
- x402 payment, 0.25 EUDemo (PLT), payer fee 0: https://ccdexplorer.io/testnet/transaction/2cd95312bd9b3b5a0d55e601242eab0cede1d8a6661941e4a0aa8072b08a6c17
- Payment from a wallet with the invoice id as memo, found by the page: https://ccdexplorer.io/testnet/transaction/47613796002382c003058a6b83aed5cf9bd8fe95712dc8bb54e69ffdd773043b

Earlier evidence (unchanged, listed in the README): the first x402 payments, the two-way badge payment
`6aceba62…`, the kill-switch drill anchor `ff074da9…`, Verify & Access anchors and the first EUDemo
payments.

## 4. Tests and verification

- `npm test`: 92 tests, 92 pass (offline; real Ed25519 and ML-DSA-65 signatures and the official
  `@x402/concordium` facilitator rules; only the networks are replaced). They include an attack bench
  (tampered amount, swapped recipient, forged signature, self-payment, underpayment, PLT paid in CCD,
  foreign sponsor, expired invoice, raced double payment, reused signature; each asserts that nothing
  reached the chain), the buyer's spend mandate, the kill switch, the settlement gates (no ZK proof or
  no buyer badge → nothing sent), the settlement legs (quoted value, one settlement per payment, a
  transfer that could not be read back keeps its id and is confirmed later), the seller guard
  (impostor payTo, copied card, missing x402 v2 header) and the ML-DSA-65 attestations (tampered
  statement, other key, tampered RegisterData bytes; OpenSSL cross-verification). New in this round
  (`test/replay-audit-health.test.js`): a settled signed payment replayed on another invoice, with its
  unsigned terms rewritten, through the public facilitator and as a transaction hash (402
  `payment_replayed` each time); wrong recipient, one unit short, one unit over and wrong asset with
  their own 402 codes before anything is sponsored; the transaction-hash proof with every on-chain
  mismatch; the ledger across a restart; the replay demo; the evidence bundle accepted by the outside
  verifier and rejected after an edited entry, a removed entry, a forged manifest, a swapped anchor and
  changed bytes on chain; the three health lights failing independently.
- CI runs the tests on every push and a GET-only check of the deployed agent every 6 hours: 20 checks
  (card hash vs on-chain anchor, official badge-check, audit chain, x402 and MCP endpoints, the on-chain
  PQ key anchor, the latest anchor's ML-DSA-65 signature, the interop record, settlements, the three health lights, the evidence bundle checked by the outside
  verifier, the replay ledger, the one-byte card check read from the registry, a Merkle inclusion proof
  of the latest receipt, the OpenAPI document, x402 Doctor's verdict, the standing x402 resource with its
  Bazaar declaration and seller proof). A third CI job runs this repository's own GitHub Action:
  the card check and x402-guard on a fresh live invoice.
- `scripts/verify.mjs` against the deployed agent: every check passes, including the Base Sepolia
  `Settlement` event and the Solana devnet transfer read from public nodes.
- On December 8, 2026 (KST) a Playwright run on the deployed, redesigned page clicked every tab: the
  one-click settlement (42 s, both legs settled), badge and CIS-8 checks, the four guard refusals, the
  ZK proof, x402 payments in CCD and EUDemo, a wallet payment, the guard on a passing and a refused
  seller, and an anchor verification with its post-quantum signature. No page errors; no horizontal
  overflow at 1440 px or 390 px.
- `scripts/verify-audit.mjs` against the deployed agent: 14 checks, all pass.
- `/`, `/deck`, `/.well-known/agent-card.json`, `/api/status`, `/api/health` and `/api/audit/export` answer HTTP 200.

## 5. Concordium components

- x402 (`@x402/concordium`, scheme `exact`, HTTP 402 v2 headers)
- Sponsored transactions (AccountTransactionV1, sponsor signature)
- Agent Registry: CIS-8004 badges `<12802,0>` (seller #1776, buyers #2008 and #1981), hosted Registry MCP, indexer, official badge-check
- CIS-8 External Key Registry `<12801,0>` (`registerExternalKey`, `owner_of_key`) as the gate for cross-chain settlement
- Concordium ID / Verify & Access (VerificationRequestV1, VerifiablePresentationV1, audit record anchor)
- RegisterData (audit-log anchors, attestation-key anchor)
- Protocol-Level Tokens (EUDemo: allow-listed through an EU-nationality Web3 ID proof, paid over x402 as a sponsored `tokenUpdate`, node `TokenTransfer` event cross-checked)
- Concordium Web SDK, gRPC / gRPC-web node API, wallet-proxy
- Beside Concordium: ERC-4337 on Base Sepolia with our source-verified settlement contract, Solana devnet transfer + memo, ML-DSA-65 (FIPS 204)

## 6. Submission details (description)

DalloPay Trusted Payment Agent lets AI agents pay and get paid on Concordium without trusting the other
side blindly. A payer agent asks for a resource and receives an HTTP 402 challenge. It signs a
Concordium V1 transaction as sender only; DalloPay's facilitator verifies it with the official x402
Concordium rules, adds its sponsor signature and submits it, so the payer pays exactly the invoice
amount and 0 CCD in fees, in CCD or in a Protocol-Level Token. Before any transaction exists, a
Pre-flight Guard checks the merchant's CIS-8004 badge live through Concordium's hosted Agent Registry
(official registry, Active, agent-card SHA-256 equal to the on-chain hash), that payTo is the badge
owner, and that the invoice is open; failures return 403/400/409. Agents check each other: the seller
verifies the buyer's badge before settlement, and the buyer checks a seller before it signs. That
buyer-side guard works on the whole ecosystem: it checked 10 live x402 sellers from other teams, paid
the 3 whose payTo is their registered agent's own wallet, and refused 6 before signing.

After a payment, DalloPay settles cross-chain only through identity. Once the buyer's Concordium ID
proof (age 18+, zero knowledge), both badges and the payment are final, the invoice is priced at a live
market quote and settled to the wallets that CIS-8 binds to the merchant's badge owner: a real Base
Sepolia transaction through our own contract, which refuses a second settlement of the same payment
and needs no funds because its gas is sponsored, and a real Solana devnet transfer. Each memo names the
Concordium transaction. Every invoice, refusal, payment, proof and settlement is written to a SHA-256
hash-chained audit log (EU AI Act Article 12) whose head and Merkle root are anchored with
RegisterData; anchors and receipts are signed with ML-DSA-65 (post-quantum, FIPS 204) and Ed25519, and
one click exports the whole trail as a signed evidence bundle that an outside script verifies. The
independent x402 checker x402 Doctor answers "verified" for our seller, including a zero-knowledge proof
about the person behind the payTo account, and a judge can pay or pin a card hash with their own
Concordium wallet in one click. The paywall is replay-proof: a payment that already settled an invoice, a wrong recipient or an amount that
is off by one unit is answered with HTTP 402 and its own error code before anything is sponsored. The
badge is also the kill switch: when a seller's owner revokes its CIS-8004 badge on chain, the agent
refuses that seller's invoices, x402 payments and Base and Solana settlement from the next call on (shown
live with a test seller that was revoked for real). An operator halt stops every money-moving path at once. Judges can run all of it in the browser at
the live demo, where one button runs the identity-gated settlement end to end, and verify it with one
command that contains no DalloPay code; agents use the remote MCP endpoint or the A2A agent cards.

Honest limits: every network is a test network and tDUSD and devnet SOL have no value; the two test
identities (seller, buyer) are both ours, and no outside user has paid one of our invoices yet; the
Base leg depends on Base's public testnet paymaster and public bundlers, and public Solana devnet
nodes sometimes refuse Cloudflare addresses, in which case the page submits the agent-signed transfer
and the agent confirms it afterwards. A leg is called settled only after it was read back from its chain.

## 7. Path to mainnet

The full plan, with what testnet does not prove and the open mainnet questions: `docs/MAINNET.md`.

1. Add a mainnet network profile (genesis, CIS-8004 and CIS-8 addresses, hosted registry), pinned and
   checked against the node at start, as testnet is today.
2. Run the facilitator from a funded DalloPay treasury account with per-merchant fee budgets, rate
   limits and alerts; move the sponsor and attestation keys into an HSM/KMS.
3. Onboard merchants with mainnet identities, badges and CIS-8 registrations for their real Base and
   Solana payout wallets; no settlement to any external wallet without an active CIS-8 link.
4. Settle in PLT stablecoins through the same sponsored tokenUpdate path; on Base the test dollar
   becomes USDC from DalloPay's treasury at the same kind of quote, with DalloPay's own paymaster
   policy and RPC; the Solana leg is sent from DalloPay's own RPC.
5. Use the Concordium ID app for holders and per-merchant Verify & Access policies (age, residence).
6. Keep the audit log in durable storage with retention rules, anchored on a schedule and after each
   settlement.
