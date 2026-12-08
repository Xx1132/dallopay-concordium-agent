<img src="docs/brand/dallopay-icon.svg" width="72" height="72" alt="DalloPay">

# DalloPay Trusted Payment Agent

**[DalloPay](https://dallopay.com) runs stablecoin payments at dallopay.com. This agent makes them safe for AI agents: Concordium ZK identity and a guard stop fraudulent or replayed agent payments before any money moves, then the merchant is settled on Base and Solana.** (Concordium testnet build.)

| 1 · DalloPay Merchant | → | 2 · Concordium ZK & Guard | → | 3 · Cross-Chain Settlement |
| --- | :-: | --- | :-: | --- |
| x402 invoice priced in USD, answered with HTTP 402 | | CIS-8004 badges, ZK 18+ proof, 0 CCD sponsored fee, replays refused with 402 | | Base Sepolia + Solana devnet, only to badge-bound wallets, Merkle root on Concordium |

[![ci](https://github.com/Xx1132/dallopay-concordium-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/Xx1132/dallopay-concordium-agent/actions/workflows/ci.yml)
![network: testnet only](https://img.shields.io/badge/network-testnet%20only-f59e0b)
![x402 v2](https://img.shields.io/badge/x402-v2%20exact-2563eb)
![Concordium CIS-8004](https://img.shields.io/badge/Concordium-CIS--8004%20%C2%B7%20CIS--8-2563eb)
![x402-guard dependencies: 0](https://img.shields.io/badge/x402--guard%20dependencies-0-34d399)
![node >= 22.13](https://img.shields.io/badge/node-%E2%89%A5%2022.13-informational)
[![x402 Doctor: live verdict](https://dallopay-concordium-agent.nanna5934.workers.dev/badge/x402-doctor.svg)](https://dallopay-concordium-agent.nanna5934.workers.dev/api/x402-doctor)

**Identity first, then the money moves.** The agent comes with `x402-guard`, a zero-dependency tool (CLI,
SDK and GitHub Action) that checks any x402 seller before an agent pays it.

- The seller and the buyer each show a CIS-8004 badge; the agent re-reads the registry before every
  invoice, payment and settlement.
- The payer pays the invoice amount and **0 CCD in fees** (x402 v2, V1 sponsored transactions, CCD or a PLT).
- A payment that was used once, goes to the wrong recipient or is one unit off is answered with HTTP 402
  and its own error code, before anything is sponsored.
- The merchant is settled on Base Sepolia and Solana devnet only to wallets its badge binds in CIS-8.
- Every decision is a leaf of a SHA-256 Merkle tree whose root is registered on Concordium; anyone can
  prove one receipt is under that root, in a browser or with one script.
- **Checked by an independent verifier.** [x402 Doctor](https://x402-doctor.fizzl.eu)'s Concordium seller
  check answers `verdict: "verified"` for our x402 resource, and `proof: "verified"` for the seller's
  zero-knowledge proof (adult, valid ID document, outside the embargoed countries). The badge above is that
  verdict, asked live.
- **Your own wallet, one click.** With Concordium Wallet for Web you can pay an x402 invoice yourself, or pin
  an agent card's hash in the CIS-8004 registry from your own account. The server demo still needs no wallet.

> **Status: test networks only** (Concordium testnet, Base Sepolia, Solana devnet). No mainnet value has
> moved, and no external audit has been done. What mainnet still needs is in [docs/MAINNET.md](docs/MAINNET.md).

**Live demo:** <https://dallopay-concordium-agent.nanna5934.workers.dev> · **API:** [`/openapi.json`](https://dallopay-concordium-agent.nanna5934.workers.dev/openapi.json) · **Threat model:** [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) · **Pitch deck:** [/deck](https://dallopay-concordium-agent.nanna5934.workers.dev/deck) ([PDF](docs/pitch-deck.pdf))

**Demo video (90 s, recorded live: 0:00 the hook on dallopay.com and why agent payments need identity and replay protection; 0:15 live proof: one-click settlement with a 0 CCD sponsored fee and real Base and Solana transactions, three attacks refused with HTTP 402, a Merkle inclusion proof, x402 Doctor's verdict; 0:55 open source: `npx` x402-guard on a mainnet-badged service, the GitHub Action, the EU AI Act Article 12 export; close on dallopay.com):** [Watch on Google Drive](https://drive.google.com/file/d/1usC88gUsNXpFpFUxsFARDMGuV9-LEJGz/view?usp=sharing) · [docs/demo-video.mp4](docs/demo-video.mp4) ([subtitles](docs/demo-video.srt)) · **The kill-switch flip recorded as it happened:** [docs/demo-video-v2.mp4](docs/demo-video-v2.mp4) · **First video (2 min 15 s):** [Watch on Google Drive](https://drive.google.com/file/d/1mVFY4ErosTGPyKLGWXy7Q4Xz9osXz4gf/view?usp=sharing)

[![Live demo](docs/screenshots/00-hero.png)](https://dallopay-concordium-agent.nanna5934.workers.dev)

## Quick start: check any x402 seller in one line

```sh
npx github:Xx1132/dallopay-concordium-agent check "https://x402-doctor.fizzl.eu/api/v1/preflight?url=https%3A%2F%2Fexample.com"
```

The first `npx` run installs this repository from GitHub (a minute or two). With nothing installed at all (one file, no dependencies, Node 20+):

```sh
curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/packages/guard/x402-guard.mjs \
  | node --input-type=module - check "https://x402-doctor.fizzl.eu/api/v1/preflight?url=https%3A%2F%2Fexample.com"
```

```text
✓ The endpoint answers HTTP 402 Payment Required  (HTTP 402)
✓ x402 v2: a PAYMENT-REQUIRED header that is base64 JSON with payment options  (x402Version 2, 13 option(s))
✓ An agent card is served at the seller’s origin  (/.well-known/agent-card.json, 5094 bytes, sha256 5c5ea65f1b0a7162…)
✓ The card names an agent in an official Concordium CIS-8004 registry  (#5120 on mainnet <10082,0>, #993 on testnet <12802,0>)
✓ The badge token belongs to the official registry contract of its network  (Mf22oVsbu3vf4Jb1cga49 on mainnet)
✓ The agent’s CIS-8004 badge is Active  (#5120 Active)
✓ SHA-256 of the card bytes served now equals the metadata hash stored on chain  (5c5ea65f1b0a7162… (agent #5120, mainnet))
✓ At least one payment option pays an address the registry vouches for  (eip155:8453 → 0x6B0F4651eD42893ab58139938175E4a69f175F25 (CIS-8 key <10081,0> for eip155:8453))
✓ No payment option contradicts the registry  (13 option(s) read)

PASS
```

That is a real run against [x402 Doctor](https://x402-doctor.fizzl.eu), a production x402 service whose
agent badge (#5120) is in the Concordium **mainnet** registry. The guard only reads; it never signs or pays.

| Command | What it checks |
| --- | --- |
| `check <url>` | HTTP 402 with x402 v2 · the agent card at the seller's origin · its CIS-8004 badge (testnet or mainnet) is Active and from the official registry · SHA-256 of the card bytes = the hash on chain · each `payTo` against what the registry vouches for |
| `card <agentId> [--network mainnet]` | The one-byte card check on its own: the bytes served now against the on-chain `metadata_hash` |
| `proof <invoice \| settlement \| entry \| tx>` | A Merkle inclusion proof of one receipt against a `RegisterData` anchor, read from the chain |
| `audit [file \| url]` | The audit evidence bundle: hash chain, Merkle root, anchors, ML-DSA-65 + Ed25519 signatures |
| `verify [id]` | Receipts, cross-chain settlements and anchors of the live agent, from public endpoints |

Exit code `0` pass, `1` fail, `2` usage or network error. Add `--json` for machine output.

### As a library

```js
import { checkEndpoint, checkCard } from 'dallopay-concordium-agent/guard'   // npm i github:Xx1132/dallopay-concordium-agent

const r = await checkEndpoint('https://seller.example/paid', {maxAmount: '1000000'})
if (r.verdict !== 'PASS') throw new Error(`do not pay: ${r.code}`)
const option = r.payable[0]          // a payment option whose payTo the registry vouches for
```

[`packages/guard/x402-guard.mjs`](packages/guard/x402-guard.mjs) is one file with no dependencies (fetch
and WebCrypto): it runs in Node, Cloudflare Workers and browsers. More in [packages/guard/README.md](packages/guard/README.md).
It is not on npm yet; install it from GitHub or copy the file.

### As a GitHub Action

```yaml
# .github/workflows/x402.yml: fail the build when your agent card drifts from its on-chain hash,
# or when your paid endpoint stops passing a buyer's guard.
jobs:
  x402-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: Xx1132/dallopay-concordium-agent@main
        with:
          command: card
          agent-id: '1776'          # your CIS-8004 agent id
          network: testnet          # or mainnet
      - uses: Xx1132/dallopay-concordium-agent@main
        with:
          url: https://your-service.example/paid   # must answer HTTP 402
          max-amount: '1000000'                    # optional price cap, smallest unit
```

Outputs: `verdict`, `code`, `report` (path of the JSON report). This repository runs the same action on
itself in [ci.yml](.github/workflows/ci.yml), on every push and every 6 hours.

## Checked by x402 Doctor

[x402 Doctor](https://x402-doctor.fizzl.eu) is an independent x402 checker whose own agent is in the
Concordium mainnet registry (#5120). Ask it yourself:

```sh
curl -s -X POST https://x402-doctor.fizzl.eu/api/v1/concordium/seller \
  -H 'content-type: application/json' -d '{"url":"https://dallopay-concordium-agent.nanna5934.workers.dev/x402/pay"}'
```

or `node scripts/doctor-check.mjs [x402-url]`, which prints the same answer line by line and exits 0 only when both the
badge and the seller proof are `verified`.

[![x402 Doctor's seller check of the live x402 URL](docs/screenshots/21-x402-doctor-verified.png)](docs/screenshots/21-x402-doctor-verified.png)

| What it checks | Its answer for DalloPay |
| --- | --- |
| The seller's agent card carries a Concordium badge (`concordium-badge/v1`) and lists this origin | yes: agent #1776, testnet registry `<12802,0>` |
| The card served now hashes to the CIS-8004 `metadata_hash` | yes |
| Every `payTo` in the 402 is the agent's wallet | `verified-wallet` → **badge `verified`** |
| A zero-knowledge seller proof at `/.well-known/concordium-proof.json`, made for this origin and `payTo`, from the `payTo` account's own credential, verified by Concordium's verifier | **proof `verified`**: adult, id-document-valid, outside-embargo |
| Quick check of the 402 (x402 v2, resource URL, Bazaar discovery extension, OpenAPI with `x-guidance`) | 0 failures, 1 warning: only test networks are offered, which is the point of a testnet build |

The Worker asks the same question at most every 30 minutes and shows the answer as it was received:
[`/api/x402-doctor`](https://dallopay-concordium-agent.nanna5934.workers.dev/api/x402-doctor) (with the `curl` above to reproduce it), the header of the
live demo, and the badge at the top of this page. Record: [docs/proof/x402-doctor-interop.json](docs/proof/x402-doctor-interop.json).
The seller proof is about our **Concordium Test IDP** identity (attributes chosen at creation); it reveals
no attribute. `/x402/pay` is a standing paid resource (0.01 test CCD) for checkers and clients.

## Your own wallet, one click

**Connect Concordium Wallet** (next to the main button) uses Concordium Wallet for Web; the page only asks
the wallet to sign and never sees a key.

| | What your wallet signs | What the agent then checks |
| --- | --- | --- |
| **Pay 0.1 test CCD over x402** | A transfer to the invoice's `payTo` with the invoice id as memo | The transaction hash is presented at the same x402 URL as `PAYMENT-SIGNATURE`; finalized, recipient, exact amount, memo, sender and first use are read from chain before the `200` and `PAYMENT-RESPONSE` |
| **Pin a card hash in CIS-8004** | `register` (or `setAgentURI` on the test agent you pinned before) on `<12802,0>`, with the URL and SHA-256 of a card the agent serves for your account | x402-guard reads the registry and compares the bytes served with the hash on chain |

Both were run on testnet from a second account of ours, standing in for a judge's wallet: payment
[`7a117a85…841430`](https://ccdexplorer.io/testnet/transaction/7a117a85bc427bb7e2a23b2eb23b68f58cb489a400e9433df0d47f830e841430), `register` of test agent #2026 [`d7e3125b…a94bf1`](https://ccdexplorer.io/testnet/transaction/d7e3125bbfe75524dc7f394e29227708d96d4523a11844b4f1eef690d9a94bf1), then
`setAgentURI` [`080546c2…76b314`](https://ccdexplorer.io/testnet/transaction/080546c273cf3504222a7eabc0ab6357933a0ebf41e261ba632446907f76b314); x402-guard PASS ([record](docs/proof/wallet-flows.json)). You
pay the network fee yourself here; the sponsored 0-fee path is the server demo.

[![The Connect Concordium Wallet panel](docs/screenshots/22-connect-wallet.png)](docs/screenshots/22-connect-wallet.png)

## What the agent does

| | Capability | Where |
| --- | --- | --- |
| 1 | **x402 v2 payments, payer fee 0 CCD**: HTTP 402 challenge, V1 sponsored transaction signed by the payer as sender only, official `@x402/concordium` facilitator rules, in CCD and in a Protocol-Level Token | `src/x402.js` |
| 2 | **Pre-flight Guard**: badge from the official registry and Active, card hash on chain, `payTo` = badge owner, invoice open; refusals before any transaction exists | `src/guard.js` |
| 3 | **Anti-replay paywall**: a ledger of settled transaction hashes and signed sender nonces; `402 payment_replayed`, `payment_wrong_recipient`, `payment_insufficient_amount` (BigInt) | `src/proof.js`, `src/store.js` |
| 4 | **Agents check each other**: the seller verifies the buyer's badge, the buyer runs a spend mandate and a seller guard before it signs | `src/registry.js`, `src/mandate.js`, `src/interop.js` |
| 5 | **Zero-knowledge age gate**: Concordium ID / Verify & Access, request and result anchored, no attribute stored | `src/zk.js` |
| 6 | **Identity-gated cross-chain settlement**: five gates, then a Base Sepolia settlement (ERC-4337, sponsored gas, our contract) and a Solana devnet transfer, only to CIS-8-bound wallets | `src/settlement.js`, `contracts/` |
| 7 | **Badge kill switch**: a seller whose owner revokes its badge is refused invoices, payments and settlement from the next call; plus an operator halt | `src/app.js` |
| 8 | **Audit trail (EU AI Act Art. 12 style)**: SHA-256 hash chain, Merkle root registered with `RegisterData`, **inclusion proofs**, one-click evidence bundle | `src/audit.js`, `src/anchor.js` |
| 9 | **Post-quantum signatures**: every anchor and receipt signed with ML-DSA-65 (FIPS 204) and Ed25519; the key fingerprint is pinned on chain | `src/attest.js` |
| 10 | **x402-guard**: the open-source guard above, also served at `POST /api/guard/check` | `packages/guard/` |
| 11 | **For agents and operators**: remote MCP (14 tools), A2A agent cards, OpenAPI 3.1, live health | `src/mcp-http.js`, `src/openapi.js` |
| 12 | **x402 Doctor compatible**: standing resource `/x402/pay`, Bazaar discovery extension on every 402, seller ZK proof, live verdict and badge | `src/app.js`, `src/x402.js`, `src/seller-proof.js` |
| 13 | **Own-wallet flows**: pay over x402 by transaction hash, pin a card hash in CIS-8004 | `web/zk-wallet.js`, `src/app.js` |

Each row in detail, with its endpoints: [docs/FEATURES.md](docs/FEATURES.md).

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    B[Buyer agent]
    J[Browser / judge]
    M[AI agent via MCP]
    D[Developer / CI]
  end
  subgraph Guard["packages/guard (0 dependencies)"]
    XG["x402-guard<br/>CLI · SDK · GitHub Action"]
  end
  subgraph Worker["Cloudflare Worker + Durable Object (SQLite, single writer)"]
    RS["x402 resource server<br/>/x402/invoices/:id"]
    G[Pre-flight Guard]
    P["Strict proof checks<br/>+ replay ledger"]
    F["Facilitator<br/>@x402/concordium rules<br/>sponsor signature"]
    S["Settlement gates<br/>+ live quote"]
    L["Audit log<br/>hash chain · Merkle tree"]
    A["Attestations<br/>ML-DSA-65 + Ed25519"]
  end
  subgraph Concordium["Concordium testnet"]
    R["CIS-8004 &lt;12802,0&gt;<br/>CIS-8 &lt;12801,0&gt;<br/>hosted Agent Registry"]
    N["Node / wallet-proxy<br/>sponsored tx · RegisterData"]
    ID[Concordium ID proofs]
  end
  subgraph Other["Settlement test networks"]
    BS["Base Sepolia<br/>ERC-4337 + settlement contract"]
    SD["Solana devnet<br/>transfer + memo"]
  end
  B -- "PAYMENT-SIGNATURE" --> RS
  J --> RS
  M -- "/mcp" --> RS
  D --> XG
  XG -- "402 · agent card" --> RS
  XG -- "agent_of" --> R
  RS --> G --> R
  RS --> P --> F --> N
  G --> ID
  RS --> S
  S --> R
  S --> BS
  S --> SD
  RS --> L -- "root + head" --> N
  L --> A
```

One `createApp` fetch handler ([src/app.js](src/app.js)) runs in the Worker ([src/worker.js](src/worker.js))
and in Node ([src/server.js](src/server.js)). All state lives in one SQLite-backed Durable Object, so
invoices, the replay ledger and the audit chain have a single writer.

```
packages/guard/     x402-guard: one file, CLI entry, package manifest
bin/cli.mjs         npx entry: check · card · proof · audit · verify
action.yml          the GitHub Action (composite, runs x402-guard)
src/                the agent: routes, x402, guard, proof checks, settlement, audit, attestations, OpenAPI, UI
scripts/            verify.mjs · verify-audit.mjs · verify-proof.mjs (no DalloPay code), smoke checks, setup scripts
contracts/          DalloTestSettlementDollar.sol (Base Sepolia, source verified)
test/               92 offline tests with real signatures
docs/               THREAT_MODEL · MAINNET · EVIDENCE · FEATURES · proofs · screenshots
```

## HTTP API

The full description is served at [`/openapi.json`](https://dallopay-concordium-agent.nanna5934.workers.dev/openapi.json)
(OpenAPI 3.1, 50 paths); a test checks that every listed path is routed. The ones to start with:

| | |
| --- | --- |
| `POST /api/invoices` | Create an invoice (the guard runs first) |
| `GET /x402/invoices/{id}` | The paid resource: `402` with `PAYMENT-REQUIRED`, then `PAYMENT-SIGNATURE` → `200` |
| `GET /x402/pay` | A standing paid resource (0.01 test CCD) that always answers `402` |
| `GET /api/x402-doctor` | x402 Doctor's live verdict on this agent |
| `POST /api/guard/check` | x402-guard on any URL, from the server |
| `POST /api/settlements` | Identity-gated settlement on Base Sepolia and Solana devnet |
| `GET /api/audit/merkle-proof?id=` | Inclusion proof of a receipt against an on-chain anchor |
| `GET /api/audit/export` | The whole audit trail as one signed evidence bundle |
| `GET /api/health` | Badge, Concordium node and relay path, checked live |
| `POST /mcp` | The same operations as MCP tools |

## Security

[docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) lists each attack, the code that stops it and the test that
proves it. The four most asked about:

| Attack | What happens | Defense | Test |
| --- | --- | --- | --- |
| Replay of a settled payment on another invoice | `402 payment_replayed`, no chain read, nothing submitted | `src/store.js` `claimProofs`, `src/app.js` `replayBlocked` | `test/replay-audit-health.test.js` |
| Recipient swap | `402 payment_wrong_recipient` before the sponsor signs | `src/proof.js` `checkSignedPayment` | `test/adversarial.test.js`, `test/replay-audit-health.test.js` |
| Forged, foreign or revoked badge; an agent card changed by one byte | `403` from the guard; `FAIL card_hash_on_chain` from x402-guard | `src/registry.js` `parseBadge`, `resolveBadge`; `packages/guard` `checkCard` | `test/trusted-agent.test.js`, `test/guard-merkle-openapi.test.js`, CI job `guard` |
| Expired or closed invoice | `400` / `409`, nothing submitted | `src/guard.js` `preflight` | `test/adversarial.test.js` |

Try the first two live: `curl -s -X POST https://dallopay-concordium-agent.nanna5934.workers.dev/api/demo/replay`.

## Verify it yourself

None of these contain DalloPay code: Node's own crypto, and chain facts from public endpoints.

```sh
# One receipt is a leaf under a Merkle root registered on Concordium
node scripts/verify-proof.mjs <invoice id>

# The whole audit trail: hash chain, Merkle root, anchors on chain, ML-DSA-65 signatures
node scripts/verify-audit.mjs

# Receipts, Base Sepolia and Solana devnet settlement legs, anchors
node scripts/verify.mjs
```

Each also runs with no checkout: `curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify-proof.mjs | node --input-type=module - <invoice id>`.
In the browser, **Audit & PQC Verify → Prove & verify inclusion** recomputes the leaf and the root with
WebCrypto and reads the anchor transaction from the Concordium wallet-proxy itself.

[![Merkle inclusion proof verified in the browser](docs/screenshots/20-merkle-inclusion-proof.png)](docs/screenshots/20-merkle-inclusion-proof.png)

How a proof is checked:

1. `leaf = SHA-256(canonical JSON of the audit entry)`
2. fold the sibling path: `SHA-256(0x01 || left || right)` at each level, giving `root`
3. read the anchor transaction from the chain; its `RegisterData` bytes are CBOR `{t:"DPAUDIT", seq, head, root}`
4. `root` and `seq` on chain must equal the computed root and the tree size

## Ecosystem interop

- **10 hackathon teams' x402 sellers** were checked by the buyer agent before it would sign: 3 paid,
  6 refused before signing, 1 asked for a buyer proof we do not present.
- **A production service on Concordium mainnet.** x402-guard verified [x402 Doctor](https://x402-doctor.fizzl.eu)
  (agent #5120, registry `<10082,0>`): card bytes equal the on-chain hash, and its Base `payTo` is the
  address of the key its badge binds in CIS-8. In the other direction, x402 Doctor's own free checks of a
  live DalloPay invoice returned payee check **pass**, badge **valid**, and a quick check with 0 failures
  and 3 warnings (test networks only, no Bazaar discovery extension, one OpenAPI field). Read-only both
  ways; nothing was paid. Record: [docs/proof/x402-doctor-interop.json](docs/proof/x402-doctor-interop.json).
- VeriFlow's hosted guard checked our seller: six checks, all pass ([record](docs/proof/veriflow-checks-dallopay.json)).

[![x402-guard on a production service](docs/screenshots/19-x402-guard-production.png)](docs/screenshots/19-x402-guard-production.png)

## Testnet today, mainnet later

| | Today (verified) | Mainnet (not done) |
| --- | --- | --- |
| Networks | Concordium testnet, Base Sepolia, Solana devnet | No transaction sent on any mainnet |
| Value | Test CCD, the testnet PLT `EUDemo`, a test dollar we deployed, devnet SOL | No stablecoin or treasury at risk |
| Identity | Badges #1776, #1981, #2008, #2012 in the testnet registry `<12802,0>` | x402-guard **reads** the mainnet registry `<10082,0>`; we hold no mainnet badge |
| Keys | Worker secrets created for testnet | KMS / HSM, rotation, separate accounts |
| Review | 92 tests, CI, 20 live smoke checks every 6 hours; x402 Doctor: verified | No external security audit |

The step-by-step plan and the open questions: [docs/MAINNET.md](docs/MAINNET.md).

## Evidence

Every transaction and recorded run is listed in [docs/EVIDENCE.md](docs/EVIDENCE.md). A few to open first:

- x402 payment, 0.25 EUDemo, payer fee 0: [`f1c8e62a…d7f742`](https://ccdexplorer.io/testnet/transaction/f1c8e62ae7d2bcfd363c5cf09ab3a2fca4451a5279a1e7f113be4bfaf5d7f742)
- its settlement on Base Sepolia [`0x381d1eda…9deaf6`](https://sepolia.basescan.org/tx/0x381d1eda9c5227f067d17a8b6f4858013b93033ad153edbc28a0c4fb729deaf6) and Solana devnet [`2waugbir…goCgfr`](https://explorer.solana.com/tx/2waugbircGaLWz8hAo6sy7zmiZgs7Nqick8VqEwCqAC67Tf8Ta6X7UyvUG8vjxP2iP1cm7uWVVFh8C1xfggoCgfr?cluster=devnet)
- the anchor that holds that receipt's Merkle root: [`16e8e482…60154e`](https://ccdexplorer.io/testnet/transaction/16e8e482a2e0a7cbd79bce8357733fad186ac9700b84b43f8b3511be2f60154e)
- a seller's badge revoked on chain, after which it was refused on three chains: [`638bee98…93e43f`](https://ccdexplorer.io/testnet/transaction/638bee989ac2ebdf0e6e1a8da37327c9d578856a6a7cfc6ea6d4b2ca2f93e43f)
- the ML-DSA-65 key pinned on chain: [`ecd22d60…883b35`](https://ccdexplorer.io/testnet/transaction/ecd22d601ae361c59608fba5e0e6fce240827de64d35b72caafa58531d883b35)

More screenshots: [docs/screenshots](docs/screenshots).

## Development

Node.js 22.13 or newer (ML-DSA-65 checks with OpenSSL need Node 24).

```sh
npm ci
npm test                      # 92 tests, offline, real ed25519 / ML-DSA-65 signatures and the official x402 rules
npm run smoke:live            # 20 GET-only checks of the deployed agent (no keys)
npm run guard -- check <url>  # x402-guard from the checkout
npm start                     # http://localhost:8787 (read-only without keys)
```

To sign, give the server testnet-only keys from files outside the repository:

```sh
SPONSOR_KEY_FILE=… SPONSOR_ADDRESS=… PAYER_KEY_FILE=… PAYER_ADDRESS=… npm start
```

Deploy: `npm run deploy` (browser wallet bundle, then `wrangler deploy`), with the secrets `SPONSOR_KEY`,
`PAYER_KEY` and `ATTESTATION_SEED`; pin the attestation keys once with `POST /api/admin/attestation-key-anchor`.
Operator halt: `PUT /api/admin/halt` with the operator token.

CI ([ci.yml](.github/workflows/ci.yml)): the tests on every push; every 6 hours and on every push, the
live smoke checks and this repository's own action (the one-byte card check and x402-guard on a live invoice).

## Honest limits

- Test networks only. tDUSD and devnet SOL have no value.
- The seller and buyer identities in the demo are both ours, and so is the account that ran the own-wallet flows; no outside user has paid one of our invoices yet.
- The seller proof is about a Concordium Test IDP identity whose attributes we chose.
- Chain facts about badges come from Concordium's hosted Agent Registry over HTTPS.
- Public Base and Solana RPC nodes sometimes refuse Cloudflare addresses; a leg is called settled only
  after it was read back from its chain.
- `x402-guard` is not published to npm; it is installed from this repository.

## References

- [Concordium Trusted Agents Hackathon](https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club)
- [x402 for Concordium (`@x402/concordium`)](https://www.npmjs.com/package/@x402/concordium)
- [Hosted Agent Registry MCP](https://agent-registry-mcp.concordium.com/mcp) · [indexer](https://agent-registry-indexer.concordium.com/)
- [Concordium badge verification standard](https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html)
- [DalloPay](https://dallopay.com)
