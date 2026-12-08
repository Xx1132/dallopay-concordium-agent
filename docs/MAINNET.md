# From testnet to mainnet

This page says what is verified today, on which network, and what each step to production still needs.
Nothing here is a mainnet result. Where we have not checked a mainnet fact ourselves, it says so.

Last updated: December 8, 2026.

## 1. Where things stand

| | |
| --- | --- |
| Networks used | Concordium **testnet**, Base **Sepolia**, Solana **devnet** |
| Value moved | Test CCD, the testnet PLT `EUDemo`, a test dollar we deployed (`tDUSD`, no value), devnet SOL |
| Mainnet transactions | **None** |
| External security audit of this code | **None** |
| Production users | **None.** The public demo pays with a demo buyer agent inside fixed limits |

## 2. What is verified on testnet

Each row can be re-checked from public endpoints with [`scripts/verify.mjs`](../scripts/verify.mjs) and
[`scripts/verify-audit.mjs`](../scripts/verify-audit.mjs) (no DalloPay code, Node 24+), or from the
transactions listed in the [README](../README.md#testnet-evidence-december-7-2026-utc).

| Area | Verified on testnet | How it is checked |
| --- | --- | --- |
| Agent identity | Seller badge #1776, buyer badges #1981 and #2008 in the official CIS-8004 registry `<12802,0>`; each agent card re-hashed against the on-chain hash | Concordium's hosted Agent Registry, read before every invoice, payment and settlement |
| Payout binding | Base and Solana payout keys registered under the badge owner in CIS-8 `<12801,0>` | `owner_of_key` must return the badge owner before any settlement leg |
| x402 payments | x402 v2, scheme `exact`, V1 sponsored transactions in CCD and in a PLT; payer fee 0 CCD | Official `@x402/concordium` facilitator rules, then an independent wallet-proxy read of sender, recipient and amount |
| Anti-replay and strict checks | A payment proof settles one invoice. Reuse, wrong recipient and wrong amount answer HTTP 402 with their own code | Ledger of transaction hashes and signed sender nonces; BigInt comparison; `POST /api/demo/replay` |
| Zero-knowledge identity | Age ≥ 18 with Concordium ID / Verify & Access; request and result anchored | Presentation verified against chain in the Worker; only a hash is stored |
| Cross-chain settlement | Base Sepolia (ERC-4337 account, public paymaster, our `DalloTestSettlementDollar` contract) and Solana devnet (transfer with memo), after five identity gates | Each leg read back from its chain; memo carries the Concordium transaction |
| Kill switch | A revoked seller badge stops its invoices, x402 offers and both settlement legs; operator halt for every money path | Test seller #2012, revoked on chain by its owner |
| Record keeping | SHA-256 hash-chained log, head and Merkle root anchored with `RegisterData`, each anchor and receipt signed with ML-DSA-65 and Ed25519 | `GET /api/audit/export` and `scripts/verify-audit.mjs` |
| Live status | Badge, Concordium node and relay path checked live | `GET /api/health` (the strip in the page header) |
| Merkle inclusion proofs | One receipt proven to be a leaf under a root registered on chain, checked by a third party | `GET /api/audit/merkle-proof`, `scripts/verify-proof.mjs`, the demo page (reads the wallet-proxy itself) |
| Seller guard as a tool | `x402-guard` (CLI, library, GitHub Action): any x402 endpoint, testnet or mainnet badges, read-only | `npx github:Xx1132/dallopay-concordium-agent check <url>` |
| Tests | 85 offline tests with real signatures, including replay and tamper attacks; 18 live smoke checks and the repository's own action every 6 hours | `npm test`, `npm run smoke:live`, CI |

## 3. What testnet does not prove

- **Real money.** No fee budget, treasury or stablecoin has been at risk.
- **Load.** One Durable Object handles every request. It has not been load-tested.
- **Public RPC limits.** Base Sepolia and Solana devnet are reached through public nodes that rate-limit;
  the health strip shows `degraded` when one of them does not answer.
- **Identity providers.** Proofs come from the testnet Test IDP, not from a real identity provider.
- **Key custody.** Keys are Worker secrets created for testnet. No HSM, no rotation procedure.
- **Regulation.** The log follows the record-keeping idea of EU AI Act Article 12. That is a design
  choice. It is not a conformity assessment and not legal advice.

## 4. Go-live plan

Status words: **Done on testnet** (works today, needs the mainnet value), **To build**, **To confirm**
(a mainnet fact we have not verified ourselves).

### 4.1 Network profile

| Step | Status |
| --- | --- |
| One network profile in `src/config.js`: genesis hash, CAIP-2 id, node, wallet-proxy, explorer. The genesis hash is checked before a node is trusted | Done on testnet |
| Mainnet addresses of the CIS-8004 and CIS-8 registries | **Read, not used.** Concordium's hosted Agent Registry serves mainnet agents under `<10082,0>` (CIS-8004) and `<10081,0>` (CIS-8); `x402-guard` pins them and has verified a mainnet agent's card and payee (x402 Doctor, #5120). We hold no mainnet badge and have sent no mainnet transaction |
| V1 sponsored transactions on mainnet (the payer-pays-0 path depends on them) | **To confirm** on the mainnet protocol version at launch |
| Refuse to start if the profile and the node disagree | To build. Today the genesis hash is compared whenever status or health is read |

### 4.2 Wallets and keys

| Step | Status |
| --- | --- |
| Separate accounts for the merchant, the fee sponsor and the anchoring account, created from a mainnet identity | To build. On testnet the sponsor also anchors |
| Sponsor and attestation keys in a KMS or HSM, signing through an API, never as a Worker secret | To build |
| Key rotation: a new ML-DSA-65 key is pinned with a new `RegisterData` transaction; old receipts stay verifiable with the old pinned key | To build. Pinning itself is done on testnet |
| Demo buyer agent and its signing endpoint removed from the mainnet build | To build. `/api/demo/*` is testnet-only by design |
| Buyer agents hold their own keys; DalloPay never signs for a payer | Done on testnet (the x402 payer signs as sender only) |

### 4.3 Sponsor (fee payer)

| Step | Status |
| --- | --- |
| Sponsor only invoices this service issued, after the guard and the strict checks pass | Done on testnet |
| Per-merchant and per-day fee budgets, with an alert before a budget runs out | To build. Testnet has per-IP and per-day demo limits only |
| Sponsor balance monitoring and automatic top-up from a treasury account | To build |
| Fee recovery: the sponsor's CCD fee priced into the merchant's settlement | To build. On testnet the sponsor's fee is recorded per payment and not charged |
| Operator halt wired to alerting and an on-call procedure | Halt exists on testnet; alerting to build |

### 4.4 PLT and stablecoins

| Step | Status |
| --- | --- |
| PLT invoices through the sponsored `tokenUpdate` path; decimals, pause state and lists read from chain | Done on testnet with `EUDemo` |
| Which PLT stablecoins are live on mainnet, and their allow-list or deny-list rules for payer and merchant accounts | **To confirm** per token with its issuer |
| Refuse an invoice when the merchant or payer is not allowed to hold the token | To build. Today a paused token is refused; list membership is left to the chain |
| Base leg: USDC from DalloPay's treasury instead of the test dollar; same once-per-payment rule | To build. dallopay.com already moves USDC on Base in production; this agent does not use that path yet |
| Solana leg: USDC (SPL) instead of devnet SOL | To build |
| Quote: more than one price source, a maximum age, and a refusal when sources disagree | Median of public sources on testnet; limits to build |

### 4.5 Identity

| Step | Status |
| --- | --- |
| Merchants register a mainnet CIS-8004 badge and bind their real Base and Solana payout wallets in CIS-8. No active binding, no settlement | Done on testnet for DalloPay's own agent |
| Verify & Access with real identity providers and the Concordium ID app | **To confirm**: issuer list and policy on mainnet |
| Per-merchant policies (age, residence) instead of one fixed 18+ rule | To build |

### 4.6 Records and operations

| Step | Status |
| --- | --- |
| Audit log anchored after each settlement and on a schedule; evidence bundle export | Done on testnet (anchoring after each settlement; export) |
| Retention period, backups and an export archive outside the Durable Object | To build |
| Dedicated RPC providers for Base and Solana with failover, in place of public nodes | To build |
| Independent security review of the guard, the facilitator path, the settlement contract and key handling | **Not started** |
| Terms, privacy notice and the merchant agreement for the agent | To build |

## 5. Order of work

1. Confirm the open mainnet facts in section 4 (sponsored transactions, PLT list rules, identity
   providers) and register a mainnet badge in the registry we already read.
2. Keys into a KMS, separate accounts, sponsor budgets and monitoring.
3. Security review. No mainnet value before it is done.
4. Mainnet profile with one merchant (DalloPay itself), small limits, CCD and one PLT, no cross-chain leg.
5. Cross-chain legs with USDC on Base, then Solana, through dedicated RPC providers.
6. Open to other merchants with their own badges and CIS-8 bindings.

We give no dates: each step depends on the confirmations in step 1 and on the review in step 3.
