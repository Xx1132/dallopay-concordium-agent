# DalloPay Trusted Payment Agent (Concordium)

An agent that takes payments for a merchant has to be sure of three things before any money moves:
the merchant is who its badge says, the receiving address really belongs to that merchant on every
chain it settles on, and the payment that arrives is the one the invoice asked for. DalloPay
([dallopay.com](https://dallopay.com)) already moves stablecoins on Base and Solana. This agent puts
Concordium identity in front of those payments: an HTTP 402 payment flow on Concordium where the payer
pays **0 CCD in fees**, a guard that refuses before a transaction exists, a link from DalloPay's
Base/Solana payout keys to its verified Concordium owner, a zero-knowledge age gate, and an audit
trail whose head is anchored on chain.

Everything below runs on Concordium **testnet** with test CCD. None of it is a mainnet payment.

**Live demo:** <https://dallopay-concordium-agent.nanna5934.workers.dev> · **Remote MCP:** `POST https://dallopay-concordium-agent.nanna5934.workers.dev/mcp` · **Agent card:** <https://dallopay-concordium-agent.nanna5934.workers.dev/.well-known/agent-card.json>

**Demo video (2 min 15 s):** [Watch on Google Drive](https://drive.google.com/file/d/1mVFY4ErosTGPyKLGWXy7Q4Xz9osXz4gf/view?usp=sharing) ([repo file](docs/demo-video.mp4)) · **Pitch deck (6 slides):** <https://dallopay-concordium-agent.nanna5934.workers.dev/deck> · [PDF](docs/pitch-deck.pdf)

Screenshots of the live demo, taken with Playwright on the deployed Worker (December 8, 2026 KST):

| x402 payment, payer fee 0 | Pre-flight Guard refusals |
| --- | --- |
| [![x402 payment](docs/screenshots/01-x402-paid.png)](docs/screenshots/01-x402-paid.png) | [![Guard](docs/screenshots/02-guard-blocked.png)](docs/screenshots/02-guard-blocked.png) |
| **Zero-knowledge 18+ proof, verified on chain** | **Article 12 audit log, anchor re-verified** |
| [![ZK proof](docs/screenshots/03-zk-proof.png)](docs/screenshots/03-zk-proof.png) | [![Audit log](docs/screenshots/04-audit-log.png)](docs/screenshots/04-audit-log.png) |

The transactions in these screenshots: CCD payment [`0fab39e0…2afbbe`](https://ccdexplorer.io/testnet/transaction/0fab39e0e4c0f6db02fcd74a58a46b9b80411e965843bec23286036c292afbbe), Verify & Access request [`e0d7cc3e…9c4ab7`](https://ccdexplorer.io/testnet/transaction/e0d7cc3e6f735cd24729c18f0c12be014849c18cb013705646f015cfab9c4ab7) and audit record [`bf3527ef…aa9f76`](https://ccdexplorer.io/testnet/transaction/bf3527efc0e13bcddf43213d871ee82af365bba0955f2e56b110fd6cd9aa9f76), audit anchor [`b36275c7…3e2259`](https://ccdexplorer.io/testnet/transaction/b36275c73adfd2217f9513716f68ff2e9d05f3322420df1729d5a641b63e2259). The same page paid 0.25 EUDemo [`4901d788…8386c6`](https://ccdexplorer.io/testnet/transaction/4901d7889d24d4c4aba7622634c7f9ac5f48f8e4fb732d309644c799ed8386c6) ([screenshot](docs/screenshots/05-x402-paid-eudemo.png)), and a payment sent from a wallet with the invoice
id as memo was picked up by the page [`168b2c14…17dcb9`](https://ccdexplorer.io/testnet/transaction/168b2c1438163896a35aa8893d0ff8db0472c1e6ad248ca0e910135b9817dcb9) ([screenshot](docs/screenshots/06-pay-from-any-wallet.png)).

## What it does

| # | Capability | How |
| --- | --- | --- |
| 1 | **HTTP x402 v2, scheme `exact`, with V1 sponsored transactions** | `GET /x402/invoices/{id}` answers `402` with a `PAYMENT-REQUIRED` header. The payer builds a V1 transfer naming the facilitator as sponsor and signs as **sender only**; it sends it back in `PAYMENT-SIGNATURE`. The facilitator runs the official `@x402/concordium` verification rules, adds the sponsor signature, submits, waits for finality and returns `PAYMENT-RESPONSE`. A second, independent read through the official wallet-proxy must agree on sender, recipient, amount and outcome before the invoice is marked paid. |
| 2 | **Pre-flight Guard** | Before an invoice is created, before a 402 challenge and again before the sponsor signs: the CIS-8004 badge must be from the official registry `<12802,0>` and `Active`, the agent card bytes must hash to the on-chain metadata hash, `payTo` must be the badge owner or its registered agent wallet, and the invoice must be open, unexpired and not already settled. A failure answers `403`/`400`/`409` and is written to the audit log; no transaction is built. |
| 3 | **Protocol-Level Tokens** | Invoices can be denominated in a PLT. Token decimals and pause state are read from the chain (`/api/plt`), never from the server; PLT payments use the same sponsored path with a `tokenUpdate` transfer, and the node's `TokenTransfer` event must match recipient, amount and token. Executed on testnet with Concordium's **EUDemo** PLT (the demo page's payer pays up to 1 EUDemo). |
| 4 | **Hosted Agent Registry MCP, CIS-8004 and CIS-8** | Badges resolve live through Concordium's hosted MCP (`https://agent-registry-mcp.concordium.com/mcp`) and indexer; the card is fetched and re-hashed on every check. DalloPay's Base (EVM) and Solana settlement keys are registered in the CIS-8 External Key Registry `<12801,0>` under the badge owner, and `owner_of_key` must return that owner. |
| 5 | **Concordium ID / Verify & Access** | Invoices of 100 CCD or more need a zero-knowledge proof of age ≥ 18. The `VerificationRequestV1` is anchored on chain; the holder answers with a `VerifiablePresentationV1`; the server verifies it against the chain and anchors only the audit-record hash. No attribute is revealed or stored. |
| 6 | **EU AI Act Article 12 audit trail** | Every invoice, guard decision, payment and proof is a SHA-256 hash-chained log entry. The head hash and the Merkle root of the log are CBOR-encoded and registered on Concordium with `RegisterData` after each settlement; `/api/audit/anchors/{tx}` re-reads the bytes from chain and recomputes them from the log. |
| 7 | **Agents can use it** | Remote MCP over Streamable HTTP at `/mcp`, the original stdio MCP (`src/mcp.js`), and an A2A agent card at `/.well-known/agent-card.json`. |
| 8 | **Payer-side spend mandate, and it pays other teams' agents** | When DalloPay's own buyer agent pays someone else's x402 resource, the seller's `PAYMENT-REQUIRED` is checked against a mandate before anything is signed (`src/mandate.js`: pinned network, allowed assets, per-purchase and daily caps, sponsored fee only, sponsor ≠ payer, payee ≠ payer, deny list, bounded timeout). It paid another hackathon team's x402 seller on testnet (below). |
| 9 | **Kill switch (human oversight)** | `PUT /api/admin/halt` (operator token) stops invoices, demo signatures, x402 settlement and the facilitator at once; reads and audit verification keep working. Halting, every refusal while halted, and resuming are audit entries, so the stop is anchored on chain with the rest of the log. |
| 11 | **Agents check each other's badge** | DalloPay's buyer agent has its own badge (#1981, card at `/.well-known/buyer-agent-card.json`). Before settlement the seller looks up the payer's CIS-8004 badge and re-hashes its card; an invoice can require it (`requireBuyerBadge`, refused with `403 guard_buyer_badge` otherwise) and the receipt names the buyer's badge. Before signing, the buyer looks up the seller's badge (`REQUIRE_SELLER_BADGE=1` makes it a hard rule in its mandate). |
| 10 | **Anyone can pay, from any wallet** | Besides x402, a CCD invoice can be paid from any Concordium testnet account: send the amount to the merchant with the invoice id as the memo (the demo page has a Concordium Wallet for Web button and shows the address and memo to copy). The page finds the transfer in the merchant's finalized transactions and accepts it only if recipient, amount and memo match and the transaction was not used before (`POST /api/invoices/{id}/direct`). The payer pays its own fee on this path. |

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    J[Judge in a browser]
    A[AI agent via MCP]
    P[Payer agent]
  end
  subgraph Worker["Cloudflare Worker + Durable Object (SQLite)"]
    UI[Live demo UI]
    MCP["/mcp (Streamable HTTP)"]
    RS["x402 resource server<br/>/x402/invoices/:id"]
    G[Pre-flight Guard]
    F["Facilitator<br/>@x402/concordium rules<br/>sponsor signature"]
    ZK[Verify & Access gate]
    L["Audit log<br/>SHA-256 chain + Merkle"]
  end
  subgraph Concordium testnet
    R["CIS-8004 &lt;12802,0&gt;<br/>hosted Registry MCP + indexer"]
    K["CIS-8 &lt;12801,0&gt;<br/>owner_of_key"]
    N["Node / wallet-proxy<br/>V1 sponsored tx, RegisterData"]
  end
  J --> UI --> RS
  A --> MCP --> RS
  P -- "PAYMENT-SIGNATURE" --> RS
  RS --> G
  G --> R
  G --> K
  G --> ZK
  RS --> F --> N
  ZK --> N
  RS --> L --> N
```

The buyer side (`scripts/pay-x402.mjs`, `payX402` in `src/x402.js`) runs the mandate before it builds a
transaction, so a refused purchase leaves nothing to sign or submit.

The same `createApp` fetch handler runs in the Worker (`src/worker.js`, one SQLite-backed Durable
Object so invoice state, nonces and the audit chain have a single writer) and in Node (`src/server.js`).

| File | Role |
| --- | --- |
| `src/app.js` | HTTP routes and the operations shared by routes and MCP tools |
| `src/x402.js` | 402 challenge, payer payload (V1 sponsored transfer), facilitator built on `@x402/concordium` |
| `src/guard.js` | Pre-flight checks and the 403/400/409 mapping |
| `src/registry.js` | Hosted Registry MCP, indexer, card hashing, CIS-8 `owner_of_key` |
| `src/cis8.js` | Settlement keys, EIP-191 / ed25519 proofs over the registry's canonical bytes, `registerExternalKey` |
| `src/zk.js` | `VerificationRequestV1` / `VerifiablePresentationV1` / audit record |
| `src/audit.js`, `src/anchor.js` | Hash-chained log, Merkle root, CBOR anchor, `RegisterData` |
| `src/chain.js` | gRPC(-web) node client plus the wallet-proxy for submission and independent checks |
| `src/ui.js`, `src/mcp-http.js`, `src/tools.js`, `src/card.js` | Demo page, remote MCP, tool definitions, agent card |

## Testnet evidence (December 7, 2026 UTC)

Accounts (all derived from one testnet-only identity issued by the Test IDP):

| Role | Account |
| --- | --- |
| Merchant A: badge #1776 owner, invoice recipient, CIS-8 owner | [`3adrt6QK…5xxPe`](https://ccdexplorer.io/testnet/account/3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe) |
| Payer B (pays 0 CCD in fees) | [`4BMJMoLj…kpq7F`](https://ccdexplorer.io/testnet/account/4BMJMoLjEJYSQWx45176iYrGiRYqrGwnpsd4pJvo47jo8kpq7F) |
| Sponsor / facilitator C (pays the fees, anchors the log) | [`4pFcKv9J…gg4vF`](https://ccdexplorer.io/testnet/account/4pFcKv9JaHz4Jp3r8gmBWoYSjTWqwta67AgvYvsQfb4DGgg4vF) |

| Step | Transaction |
| --- | --- |
| x402 payment 1: 0.01 CCD B → A, V1 sponsored by C (payer fee 0, sponsor fee 6.653535 CCD) | [`f25c5737…990a21`](https://ccdexplorer.io/testnet/transaction/f25c57379f4f18434f4e0f7e538bebe195090ae4db4ccc49538cd82b67990a21) |
| Audit anchor after payment 1 (`RegisterData`, entries 1–3, re-verified from chain) | [`76791921…c7d4cc`](https://ccdexplorer.io/testnet/transaction/76791921e55c4484e43acab97f66e0767c0558f6745ffab4c0b4cf1fa7c7d4cc) |
| x402 payment 2 from the demo UI (HTTP 200 after 8.8 s) | [`aac432a1…fea34b`](https://ccdexplorer.io/testnet/transaction/aac432a1014082c0e8019f1db101b219dc776b3dac9a05e81f2e0ff3d1fea34b) |
| Audit anchor after payment 2 (entries 1–16) | [`711da4b9…6aa409`](https://ccdexplorer.io/testnet/transaction/711da4b9395f7df87080d2f63cc1881d58006df87353e96c298d530e486aa409) |
| CIS-8 `registerExternalKey`: Base settlement key `0x0A61334A398B17C9dC0092090f23Fa936e67A9db` → A | [`d8f3adf3…58a0ec`](https://ccdexplorer.io/testnet/transaction/d8f3adf3cb531c6a10d12abb36ba6af1e36597ca37a9e2ef6ae013dd7958a0ec) |
| CIS-8 `registerExternalKey`: Solana settlement key `5sWN5mTH2KZN9KrDBVyw8hKk4XMuw7HhCQMYFZQs9aGL` → A | [`af61780b…6e6ced`](https://ccdexplorer.io/testnet/transaction/af61780b8ae146fb3c3820515c5c9b69f6c0c160fc86a45f621bb8fa256e6ced) |
| Verify & Access: anchored `VerificationRequestV1` (age ≥ 18) | [`9da28ad3…f01742`](https://ccdexplorer.io/testnet/transaction/9da28ad39ea48eb0afdf431f5a16922321a1821508686d2bb4aec9f3cef01742) |
| Verify & Access: anchored audit-record hash after the proof verified | [`7c137e18…1c8d1d`](https://ccdexplorer.io/testnet/transaction/7c137e1808e17b51d2095acdbdd19232b6e28df07cbfe95c2f0bbe10f61c8d1d) |
| Sponsor account C created (credential deployment) | [`7fe2ae45…8ae37c`](https://ccdexplorer.io/testnet/transaction/7fe2ae45e0b9e20bef667f3a03e53fc5638c98ee8fdc660ce5c78f42408ae37c) |
| Sponsor C funded with 500 test CCD from A | [`0c4e3c0f…cb9c6f`](https://ccdexplorer.io/testnet/transaction/0c4e3c0fe124b13a217b48b8446fd37018b78f47b1163890c93c55828fcb9c6f) |

The same flows through the **deployed Worker** (`dallopay-concordium-agent.nanna5934.workers.dev`):

| Step | Transaction |
| --- | --- |
| x402 payment: 0.01 CCD B → A, V1 sponsored by C (payer fee 0, sponsor fee 6.657218 CCD) | [`3b068e1e…109f60`](https://ccdexplorer.io/testnet/transaction/3b068e1ed058d886f47f8f969fcb255a0a5a046dcba86faa3e40db93f3109f60) |
| Audit anchor after that payment (`/api/audit/anchors/{tx}` → `matches: true`) | [`bbbb7872…05a251`](https://ccdexplorer.io/testnet/transaction/bbbb787217f186649cbd6de6b207c504ab1d1a6e72a9da471d0c4e583e05a251) |
| Verify & Access request anchored by the Worker | [`cdee138a…49f882`](https://ccdexplorer.io/testnet/transaction/cdee138ad50867f58a91e0239d532e5512f56fba0b7ac045aab12cc73949f882) |
| Proof verified in the Worker (gRPC-web), audit-record hash anchored | [`bf1c13ab…5a4ec3`](https://ccdexplorer.io/testnet/transaction/bf1c13ab6ea59ff367dcad0781eaef6fd5ef29b24c1094bacdfee28b595a4ec3) |
| Demo-identity proof built inside the Worker (2.4 s), verified, audit-record hash anchored; the same session then opened a 150 CCD invoice | [`712e94e5…166ff8`](https://ccdexplorer.io/testnet/transaction/712e94e55e256258663ca409f4193f315cc0f802e7d08e1674854611d5166ff8) |
| Sponsor C topped up with 3,000 test CCD from A | [`7f163179…8dc433`](https://ccdexplorer.io/testnet/transaction/7f163179b2e388560ad33ff77a36e72bd8291ff7f15cd6f8fb08f08a1b8dc433) |
| Buyer agent registered as CIS-8004 agent #1981 / card re-anchored (official `badge-check`: every check true) | [`b5690b69…1e26bc`](https://ccdexplorer.io/testnet/transaction/b5690b69fe660b434b3afa07ebaa8ce47a83406f97d4c4b0764011e3931e26bc) / [`a5ccc2f1…ea46fc`](https://ccdexplorer.io/testnet/transaction/a5ccc2f134e82057f6149ef0f7885945fb13d5dd4162ef68893852fac9ea46fc) |
| x402 payment where both agents checked each other: buyer #1981 checked seller #1776 before signing, the invoice required the buyer's badge and the seller verified it before settlement ([record](docs/proof/two-way-badge-x402.json)) | [`6aceba62…cb7a2e`](https://ccdexplorer.io/testnet/transaction/6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e) |
| Direct wallet payment: 0.01 CCD transfer with the invoice id as memo, found by the page and settled | [`168b2c14…17dcb9`](https://ccdexplorer.io/testnet/transaction/168b2c1438163896a35aa8893d0ff8db0472c1e6ad248ca0e910135b9817dcb9) |
| PLT x402 payment from the demo page (EUDemo selected), 0.25 EUDemo | [`4901d788…8386c6`](https://ccdexplorer.io/testnet/transaction/4901d7889d24d4c4aba7622634c7f9ac5f48f8e4fb732d309644c799ed8386c6) |
| **PLT x402 payment:** 0.5 EUDemo B → A as a sponsored `tokenUpdate` (payer fee 0, sponsor fee 8.498224 CCD), `TokenTransfer` event cross-checked | [`08b72311…65f8c9`](https://ccdexplorer.io/testnet/transaction/08b72311a9924b4fd29237325f9a8f9352d9f61b075ae6fa81db48c9fa65f8c9) |
| Kill-switch drill: halted, an invoice refused with `503 agent_halted`, resumed; audit head (entries 1–22) anchored | [`ff074da9…ee7cda`](https://ccdexplorer.io/testnet/transaction/ff074da90b9c22782cab573eafd775b6d44c1fac1473987c0583b27426ee7cda) |
| Badge #1776 re-anchored to the deployed agent card (`setAgentURI`, SHA-256 `0b56ad95…2280f`); the official `badge-check` reports every check true | [`d4ef4d3e…194bf0`](https://ccdexplorer.io/testnet/transaction/d4ef4d3ee919e81fe22d76901602294452fc54488ea50bca84986fb6c3194bf0) |

Balances read from the wallet-proxy after payment 1: B went from 19,993.366297 to 19,993.356297 CCD
(exactly the 0.01 CCD invoice, no fee); the wallet-proxy reports the fee under `sponsor.cost` for C.

Guard refusals recorded against live registry data: an invoice to B (not the badge owner) → `403
guard_payto_owner`; testnet badge `JyP9U6SVHZgayqA5XfHfA` (agent #11, `Revoked`) → `403
guard_badge_active`; 150 CCD without a proof → `403 guard_zk_identity`; the same 150 CCD with the
verified session above → accepted.

Badge #1776 (`JyP9YR7FtcBfA9LCHLQHU`) was registered and its card re-anchored on December 5, 2026
([`ff1e9345…8eca8c`](https://ccdexplorer.io/testnet/transaction/ff1e93450c99dee66850c8cda1ac836e7574cc7a510983d44a1926371e8eca8c),
[`cc6090f1…5de779`](https://ccdexplorer.io/testnet/transaction/cc6090f1a6b0e70702f0baf50138692bd1ee7cd803aae4c7f83503d5ed5de779)).
The earlier memo-based flow and its payment [`5e3d894f…08ab53`](https://ccdexplorer.io/testnet/transaction/5e3d894fba21abbf46d7916f8555a6faa87a2c521d0dc08f318d533d3408ab53)
remain available through `src/cli.js` and the stdio MCP.

### PLT: EUDemo

EUDemo is an allow-listed testnet PLT. A and B joined its allow list through Concordium's public
testnet allowlist service: each account proved EU nationality as a Web3 ID statement (attribute in a
set, nothing revealed), Concordium's verifier checked it, and the distribution backend added the
account to the allow list and sent it 100 test EUDemo (A [`31f7f733…b0e32d`](https://ccdexplorer.io/testnet/transaction/31f7f733a9004a68a029119eb51ea0762e4b3241c203e9074b7cc81360b0e32d),
B [`c6871ad0…a796e2`](https://ccdexplorer.io/testnet/transaction/c6871ad06e7597d9e4e036bb235f35dd12c3709348037eae1947a83daca796e2)). The first x402 payment in EUDemo ran locally
against testnet: 0.25 EUDemo B → A, [`0bc5bdf2…88b9f4`](https://ccdexplorer.io/testnet/transaction/0bc5bdf2519d906a29e7e08c2e1efff74be697e211fcca21012bd1886f88b9f4) (`cost` 0 for B,
`sponsor.cost` 8.498224 CCD for C, one `TokenTransfer` event). Balances read from the node afterwards:
A 100.25 EUDemo, B 99.75 EUDemo.

### Paying another team's agent

DalloPay's buyer agent paid PayOnce's x402 `check_payee` resource (another Trusted Agents team) with
`scripts/pay-x402.mjs`: the mandate passed all ten checks, B signed as sender, PayOnce's facilitator
sponsored and settled it: 0.01 CCD B → PayOnce, payer fee 0, [`f2d22e06…df0d7a`](https://ccdexplorer.io/testnet/transaction/f2d22e065033340af76d1aac98ea60f9b72d7b4f93c1546554f4aa82fddf0d7a).
The full exchange is in [`docs/proof/interop-payonce-x402.json`](docs/proof/interop-payonce-x402.json).
PayOnce answered `UNVERIFIED` for merchant A, correctly: A is backed by a personal Test IDP identity
and has not bound a name in PayOnce's payee book.

Notes. The sample accounts on this page are DalloPay's own test accounts; the ZK proofs come from a
testnet demo identity, and the Concordium Wallet for Web buttons ask the extension when it is
installed. Anyone can pay an invoice from their own wallet (below).

## What a judge can re-check

Every row is a command or a link, not a claim.

| Property | How to check it |
| --- | --- |
| The deployed card is the one badge #1776 anchors | `npm run smoke:live` (card SHA-256 vs the on-chain hash, official `badge-check`), also run by CI every 6 hours |
| The payer really pays 0 fees, in CCD and in a PLT | The `cost` and `sponsor.cost` fields of the payment transactions above |
| Nothing reaches the chain when an attacker tampers | `node --test test/adversarial.test.js`: edited amount, swapped recipient, forged signature, self-payment, underpayment, PLT paid in CCD, foreign sponsor, expired invoice, two signatures raced at one invoice, a signature reused on a twin invoice; each asserts zero submitted transactions |
| The buyer refuses bad sellers before signing | `node --test test/mandate.test.js` |
| The audit log has not been edited | `GET /api/audit` recomputes the chain; `GET /api/audit/anchors/{tx}` re-reads the anchored bytes from chain |
| The agents check each other | `node --test test/two-way.test.js`, and the receipt of [`6aceba62…cb7a2e`](https://ccdexplorer.io/testnet/transaction/6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e) in [docs/proof](docs/proof/two-way-badge-x402.json) |
| The operator can stop it | The kill-switch drill above, and its audit entries `agent.halted`, `payment.refused_halted`, `agent.resumed` |

## Run

Node.js 22.13 or newer.

```sh
npm ci
npm test                      # 50 tests, offline, real ed25519 signatures and the official x402 rules
npm run smoke:live            # GET-only checks of the deployed agent (no keys)
npm start                     # http://localhost:8787 (read-only without keys)
```

To sign, give the server testnet-only keys from files outside the repository:

```sh
SPONSOR_KEY_FILE=… SPONSOR_ADDRESS=… PAYER_KEY_FILE=… PAYER_ADDRESS=… npm start
```

A key file holds a Concordium Wallet "Export private key" JSON, or a 32-byte ed25519 sign key in hex
with its address. The service refuses non-testnet exports.

Deploy: `npm run deploy` (builds the browser wallet bundle and runs `wrangler deploy`), then
`wrangler secret put SPONSOR_KEY` and `wrangler secret put PAYER_KEY`.

Scripts: `npm run cis8:register` (register settlement keys in CIS-8), `node scripts/zk-demo-holder-upload.mjs`
(load the testnet demo identity into a deployment, `ADMIN_TOKEN` secret), `npm run zk:holder` (answer a
Verify & Access request with a testnet identity), `npm run pay:x402 -- <url> [out.json]` (the buyer agent
pays any Concordium x402 resource within its mandate, `PAYER_KEY_FILE`/`PAYER_ADDRESS`).

Kill switch: `curl -X PUT $AGENT/api/admin/halt -H "authorization: Bearer $ADMIN_TOKEN" -d '{"halted":true,"reason":"…"}'`
(`{"halted":false}` resumes). `GET /api/status` shows the state.

CI (`.github/workflows/ci.yml`): `npm test` on every push, and the live smoke check every 6 hours.

## Path to mainnet

1. **Network profile.** Mainnet genesis, the mainnet CIS-8004 and CIS-8 contract addresses and the
   mainnet hosted registry, pinned and checked against the node at start, as testnet is today.
2. **Sponsor operations.** The facilitator account becomes a funded DalloPay treasury account with a
   per-merchant fee budget, rate limits and alerts; the sponsor key moves to an HSM or KMS. The kill
   switch is wired to alerting, and buyer mandates are signed per customer instead of a default.
3. **Merchants.** Each merchant gets a mainnet identity, a badge and CIS-8 registrations for its real
   Base and Solana payout wallets; DalloPay refuses settlement to any external wallet without an
   active CIS-8 link to the badge owner.
4. **Stablecoins.** Settle in PLT stablecoins through the same sponsored `tokenUpdate` path.
5. **Identity.** Use the Concordium ID app for holders and per-merchant policies (age, residence) in
   Verify & Access requests.
6. **Records.** Keep the audit log in durable storage with retention rules and anchor it on a schedule
   as well as after each settlement.

## References

- [Concordium Trusted Agents Hackathon](https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club)
- [x402 for Concordium (`@x402/concordium`)](https://www.npmjs.com/package/@x402/concordium)
- [Hosted Agent Registry MCP](https://agent-registry-mcp.concordium.com/mcp) · [indexer](https://agent-registry-indexer.concordium.com/)
- [Official testnet registry](https://testnet-agent-registry.concordium.com/dashboard)
- [Concordium badge verification standard](https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html)
