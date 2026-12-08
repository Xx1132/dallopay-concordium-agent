# Threat model

What an attacker can try against this agent, what stops each attempt, where that code is, and which test
proves it. Scope: the Worker in this repository on **test networks** (Concordium testnet, Base Sepolia,
Solana devnet). The mainnet gaps are in [MAINNET.md](MAINNET.md); this document does not claim they are closed.

Last reviewed: December 8, 2026. No external security audit has been done.

## 1. What is protected

| Asset | Why it matters |
| --- | --- |
| The merchant's revenue | A payment must reach the invoice's `payTo`, in full, once |
| The fee sponsor's balance | The facilitator pays the Concordium fee of every payment it sponsors |
| The settlement treasury | It signs transfers on Base Sepolia and Solana devnet |
| The identity verdict | "This seller is agent #N" must mean the on-chain record says so now |
| The audit trail | Every decision must be provable later, to someone who does not trust the operator |
| The signing keys | Sponsor key, demo payer key, attestation seed (Worker secrets) |

## 2. Actors and trust

| Actor | Trusted for | Not trusted for |
| --- | --- | --- |
| Payer agent | Nothing | Amount, recipient, asset, signature, the `accepted` block it attaches, reuse of old payments |
| Seller (another team's x402 service) | Nothing | Its 402 answer, its agent card, its `payTo` |
| Anyone on the internet | Nothing | Rate, input shape, URLs given to the guard |
| Concordium chain (finalized state) | Truth about transactions and RegisterData | — |
| Concordium's hosted Agent Registry and wallet-proxy | Reporting chain state over HTTPS | Availability. A failed read is a refusal, never a pass |
| Public Base and Solana RPC nodes | Reading back a transaction | Availability; a leg is "settled" only after it was read back |
| The operator (us) | Running the Worker, holding the keys | Rewriting history: the log is hash-chained, anchored on chain and signed |

## 3. Attacks and defenses

### 3.1 Payment

| # | Attack | Defense | Code | Test |
| --- | --- | --- | --- | --- |
| P1 | **Replay.** A payment that settled invoice A is presented for invoice B: the same `PAYMENT-SIGNATURE`, the same header with its unsigned `accepted` block rewritten, or its transaction hash | A ledger with a primary key holds `tx:<hash>` and `nonce:<sender>:<n>` of every settled payment. A hit is refused without a chain read: `402 payment_replayed`. The claim is taken together with the invoice lock, before anything is submitted | `src/store.js` `claimProofs`; `src/app.js` `replayBlocked`, `x402`, `facilitate`, `acceptTransfer` | `replay-audit-health.test.js`: "x402 anti-replay…", "replay ledger…", "replay demo…" |
| P2 | **Recipient swap.** The payer signs a transfer to its own address and claims the invoice terms, or edits the recipient after signing | The signed transaction is decoded and its recipient compared with `payTo` before the facilitator sees it: `402 payment_wrong_recipient`. An edit after signing breaks the sender signature (facilitator rule). After settlement the recipient is read again from the wallet-proxy | `src/proof.js` `signedPaymentFacts`, `checkSignedPayment`; `src/app.js` `facilitate` (cross-check) | `adversarial.test.js`: "recipient swapped after signing…", "payer signs a transfer to its own address…"; `replay-audit-health.test.js`: "x402 strict checks…" |
| P3 | **Underpayment or overpayment**, including amounts that differ only beyond 2^53 | Amounts are compared as exact integers (BigInt, smallest unit): `402 payment_insufficient_amount` or `payment_amount_mismatch`. No float is ever parsed | `src/proof.js` `units`, `amountError` | `replay-audit-health.test.js`: "amounts are compared as exact integers…"; `adversarial.test.js`: "payer underpays…" |
| P4 | **Asset confusion.** A PLT invoice paid with a CCD transfer of the same number of units | Asset compared before sponsoring: `402 payment_wrong_asset`. PLT decimals are read from chain, never from the payer | `src/proof.js` `checkSignedPayment`; `src/x402.js` `pltInfo` | `adversarial.test.js`: "a PLT invoice paid with a CCD transfer…"; `trusted-agent.test.js`: "PLT: a payload built with the wrong token decimals…" |
| P5 | **Expired or closed invoice** paid with a valid signature | The guard runs again at settlement: invoice open, not expired, `payTo` unchanged since issue (`400` / `409`) | `src/guard.js` `preflight` (`invoice_open`, `invoice_unexpired`, `invoice_payto_pinned`) | `adversarial.test.js`: "an expired invoice cannot be paid…"; `trusted-agent.test.js`: "pre-flight guard: expired, reused and payTo-changed invoices" |
| P6 | **Double payment race.** Two valid signatures at one invoice at once | `OPEN → SETTLING` is one SQL statement in a single-writer Durable Object; the loser gets the first receipt or `409` | `src/store.js` `lockInvoice`, `finishInvoice` | `adversarial.test.js`: "two different valid signatures raced at one invoice…" |
| P7 | **Forged or tampered signature**, or a transaction sponsored by someone else | The official `@x402/concordium` facilitator rules: signature against the sender's on-chain keys, sponsor must be this facilitator, expiry window | `src/x402.js` `createFacilitator` | `adversarial.test.js`: "a forged sender signature…", "amount edited after signing…", "a transaction sponsored by someone else…" |
| P8 | **Someone else's transfer** presented as a payment (by hash) | The transfer must be finalized, successful, to `payTo`, of the exact amount, with this invoice id as memo, not from the payee, and from the payer the proof names | `src/proof.js` `checkTransferProof`; `src/app.js` `acceptTransfer` | `replay-audit-health.test.js`: "x402 proof by transaction hash…"; `direct-payment.test.js` |
| P9 | **Draining the sponsor.** Using the facilitator to pay fees for payments that are not ours | The facilitator endpoints accept only requirements this service issued for a stored invoice; per-address and per-day limits on invoices, demo signatures and proofs | `src/app.js` `/facilitator/*` route, `createInvoice`, `demoPayerSign` (`store.hit`) | `trusted-agent.test.js`: "facilitator endpoints only sponsor requirements this service issued"; `adversarial.test.js`: "demo payer: pays EUDemo up to 1 EUDemo…" |

### 3.2 Identity

| # | Attack | Defense | Code | Test |
| --- | --- | --- | --- | --- |
| I1 | **Forged badge.** A badge token from another contract, or a badge string that does not decode | The token address must decode to the official registry contract of its network (testnet `<12802,0>`); otherwise `403 foreign_registry` | `src/registry.js` `parseBadge`; `packages/guard/x402-guard.mjs` `decodeBadge` (`badge_official`) | `trusted-agent.test.js`: "pre-flight guard blocks before any transaction exists"; `guard-merkle-openapi.test.js`: "…a forged badge" |
| I2 | **Revoked badge** keeps selling | Status is read from the registry before every invoice, 402 offer, sponsored payment and settlement leg. Nothing is cached across requests | `src/guard.js` `preflight` (`badge_active`); `src/settlement.js` `gates` | `crosschain-pq.test.js`: "kill switch: a seller paid and settled while its badge is Active is refused…" |
| I3 | **Copied or edited agent card.** A site serves another agent's card, or changes one byte of its own | The SHA-256 of the bytes served now must equal the `metadata_hash` on chain. One byte off fails. CI runs this against the live card on every push and every 6 hours | `src/registry.js` `resolveBadge` (`card_hash_matches`); `packages/guard/x402-guard.mjs` `checkCard`, `checkEndpoint` (`card_hash_on_chain`) | `guard-merkle-openapi.test.js`: "the one-byte card check…", "the agent card the Worker serves hashes, byte for byte…"; CI job `guard` |
| I4 | **payTo is not the agent's.** A real badge, somebody else's receiving address | `payTo` must be the badge owner or its registered agent wallet (`403`). For other teams' sellers: `payTo` must be the wallet of the agent their own card names | `src/guard.js` `preflight` (`payto_owner`); `src/interop.js` `guardSeller`; `packages/guard` `vouch` | `trusted-agent.test.js`: "pre-flight guard blocks…"; `crosschain-pq.test.js`: "seller guard: … payTo elsewhere is refused before signing"; `guard-merkle-openapi.test.js`: "…a swapped payTo" |
| I5 | **Cross-chain payout redirection.** Settle to a Base or Solana address the merchant never bound | The payout key must be registered under the badge owner in CIS-8 (`owner_of_key`), re-checked per settlement; the guard vouches an EVM `payTo` only if it is the address of the CIS-8 key | `src/registry.js` `verifyCrossChainLink`; `src/settlement.js` `gates`; `packages/guard` `vouch`, `evmAddress` | `crosschain-pq.test.js`: "settlement: all gates pass -> … CIS-8-bound address…"; `guard-merkle-openapi.test.js`: "an EVM payTo is vouched only when…" |
| I6 | **Unverified buyer** on an invoice that requires a buyer badge; missing age proof on a high-value invoice | Buyer badge looked up before anything is submitted (`403 guard_buyer_badge`); invoices of 100 CCD or more need a verified zero-knowledge proof, one proof per invoice | `src/app.js` `facilitate`, `createInvoice`; `src/zk.js` | `two-way.test.js`; `trusted-agent.test.js`: "pre-flight guard blocks…" |
| I7 | **Hostile seller terms** against our own buyer agent | The buyer's mandate is checked before a transaction is built: price cap, daily cap, sponsor required, network pinned, deny list | `src/mandate.js` `checkMandate`; `src/x402.js` `payX402` | `mandate.test.js` (3 tests) |

### 3.3 Records

| # | Attack | Defense | Code | Test |
| --- | --- | --- | --- | --- |
| R1 | **Edited, removed or reordered log entry** | Each entry commits to the one before it (SHA-256); the head and the Merkle root are registered on chain; anyone recomputes them | `src/audit.js` `entryHash`, `verify`, `merkleRoot`; `src/anchor.js` | `trusted-agent.test.js`: "audit log is a SHA-256 hash chain…"; `replay-audit-health.test.js`: "audit export: … catches tampering" |
| R2 | **A receipt that was never in the log**, or a forged inclusion proof | The proof is the entry plus its sibling path; a third party recomputes leaf and root and reads the root from the chain. Wrong entry, wrong sibling, wrong index or other bytes on chain all fail | `src/audit.js` `merkleProof`, `merkleFold`; `src/app.js` `merkleProofFor`; `scripts/verify-proof.mjs` | `guard-merkle-openapi.test.js`: "Merkle proofs: for every tree size…", "inclusion proof API…" |
| R3 | **Substituted anchor or key.** The server shows different bytes than it registered, or swaps its signing key | Verifiers read RegisterData from the public wallet-proxy, not from this server; the ML-DSA-65 + Ed25519 key fingerprint is itself pinned on chain | `src/app.js` `verifyAnchor`, `verifyKeyAnchor`; `scripts/verify-audit.mjs`, `scripts/verify.mjs` | `crosschain-pq.test.js`: "audit anchor: … tampered bytes are not attested"; `replay-audit-health.test.js`: "audit export…" |
| R4 | **Personal data in the log** | Entries hold accounts, badges, hashes and verdicts only; the identity proof leaves an audit hash, no attributes | `src/audit.js` (header), `src/zk.js` | `trusted-agent.test.js`: flow tests assert entry types |

### 3.4 Own-wallet flows

| # | Attack | Defense | Code | Test |
| --- | --- | --- | --- | --- |
| W1 | **The page takes the user's key** | The page only calls Concordium Wallet for Web (`sendTransaction`); no key, seed or signature ever reaches the page or the server | `web/zk-wallet.js` | — (by construction; review the 50-line module) |
| W2 | **A pin overwrites one of the user's real agents** | The plan uses `setAgentURI` only on an Active agent of that account whose `agent_uri` is the card this demo serves for it; otherwise it registers a new agent | `src/app.js` `pinPlan` | `doctor-wallet.test.js`: "own wallet, CIS-8004: … never touches other agents…" |
| W3 | **A pin result claimed for someone else's transaction**, or before finality | The result needs a finalized, successful transaction sent by that account, and the registry's record of the agent; the card hash is then checked by x402-guard | `src/app.js` `pinResult` | same test |
| W4 | **A served card changes after it was pinned** | The judge card is a pure function of the account; x402-guard fails the hash check on any changed byte | `src/card.js` `judgeCard`; `packages/guard` `checkCard` | `guard-merkle-openapi.test.js`: "the one-byte card check…" |

### 3.5 Service

| # | Attack | Defense | Code | Test |
| --- | --- | --- | --- | --- |
| S1 | **SSRF through the guard.** Asking the server to fetch internal URLs | https only, no IP literals or local names, redirects not followed, 25 s timeout, body capped at 256–512 KB | `src/interop.js` `sellerUrl`; `packages/guard` `fetchBounded` | `crosschain-pq.test.js`: "seller guard: no x402 v2 header…" (rejects `http://127.0.0.1`); `guard-merkle-openapi.test.js`: "guard over HTTP… refuses private hosts" |
| S2 | **Abuse of public demo endpoints** to burn test funds | Fixed demo limits (0.05 CCD, 1 EUDemo), per-address and per-day counters, anchoring at most twice per 5 minutes | `src/config.js` `LIMITS`; `src/store.js` `hit` | `adversarial.test.js`: "demo payer…" |
| S3 | **A compromised or misbehaving agent keeps paying** | Operator halt stops every path that signs or sponsors; a revoked badge stops that seller. Both are audited | `src/app.js` `assertRunning`, `setHalt` | `adversarial.test.js`: "kill switch: the operator halts the agent…" |
| S4 | **Admin endpoint guessing** | Bearer token compared in constant time; without a configured token the routes answer 401 | `src/app.js` `timingSafeEqual` | `trusted-agent.test.js`: "demo holder: the admin upload needs the bearer token…" |
| S5 | **A dependency of the standalone guard is hijacked** | `x402-guard` has no dependencies: one file, WebCrypto only | `packages/guard/x402-guard.mjs` | `guard-merkle-openapi.test.js`: Keccak-256 and address derivation checked against a reference implementation |

## 4. Known limits (not defended today)

- **The hosted registry is a trust point.** Chain facts about badges come from Concordium's hosted Agent
  Registry over HTTPS, not from a node this project runs. A registry outage means refusals, not passes.
- **Keys are Worker secrets.** No HSM, no rotation procedure, one operator. See MAINNET.md 4.2.
- **One Durable Object.** A single instance orders all writes. It has not been load-tested, and a long
  outage of it stops the service.
- **Entries after the latest anchor** are covered by the hash chain and a signed manifest, not yet by a
  root on chain. An anchor follows every settlement.
- **The Merkle tree pairs the last node of an odd level with itself.** The anchor also records the tree
  size, and proofs are checked against index and size, so a duplicated-leaf forgery does not verify; a
  tree with domain-separated leaves (RFC 6962 style) would be the stricter design.
- **A transfer proven by hash is bound to its invoice by the memo.** A sponsored payment carries no memo;
  it is bound by the ledger (sender nonce) and by the invoice lock instead.
- **Public RPC nodes** for Base Sepolia and Solana devnet rate-limit and sometimes refuse Cloudflare
  addresses. A leg is then reported as signed-for-relay or pending, never as settled.
- **Privacy of the audit log.** Account addresses and transaction hashes in the public log are
  pseudonymous, not anonymous.
- **No external audit.** The settlement contract is small and source-verified, but unreviewed.

## 5. Reporting

Open an issue at <https://github.com/Xx1132/dallopay-concordium-agent/issues>. Do not include secrets.
Everything here is testnet; there is no bounty.
