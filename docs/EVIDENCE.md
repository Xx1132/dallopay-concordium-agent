# Testnet evidence

Transactions and records a reader can open and re-check. Every network here is a test network
(Concordium testnet, Base Sepolia, Solana devnet); none of this is a mainnet payment. The one mainnet
fact in this repository is read-only: x402-guard checked a production service's badge in the Concordium
mainnet registry ([proof/x402-doctor-interop.json](proof/x402-doctor-interop.json)).

## What a reader can re-check

Every row is a command or a link, not a claim.

| Property | How to check it |
| --- | --- |
| The deployed card is the one badge #1776 anchors | `npm run smoke:live` (card SHA-256 vs the on-chain hash, official `badge-check`), also run by CI every 6 hours |
| The payer really pays 0 fees, in CCD and in a PLT | The `cost` and `sponsor.cost` fields of the payment transactions above |
| Nothing reaches the chain when an attacker tampers | `node --test test/adversarial.test.js`: edited amount, swapped recipient, forged signature, self-payment, underpayment, PLT paid in CCD, foreign sponsor, expired invoice, two signatures raced at one invoice, a signature reused on a twin invoice; each asserts zero submitted transactions |
| The buyer refuses bad sellers before signing | `node --test test/mandate.test.js` |
| The audit log has not been edited | `GET /api/audit` recomputes the chain; `GET /api/audit/anchors/{tx}` re-reads the anchored bytes from chain |
| A used payment cannot pay a second invoice; a wrong recipient or amount is refused with its own code | `curl -s -X POST $AGENT/api/demo/replay` (three live attempts, three HTTP 402); `node --test test/replay-audit-health.test.js` |
| The whole audit trail as one signed, anchored file | `curl -s -o evidence.json $AGENT/api/audit/export && node scripts/verify-audit.mjs evidence.json`, or with no checkout: `curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify-audit.mjs \| node --input-type=module -` |
| Badge, node and relay path are up right now | `curl -s $AGENT/api/health` |
| The agents check each other | `node --test test/two-way.test.js`, and the receipt of [`6aceba62…cb7a2e`](https://ccdexplorer.io/testnet/transaction/6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e) in [docs/proof](proof/two-way-badge-x402.json) |
| Revoking a badge stops Concordium payments and Base + Solana settlement | `curl -s $AGENT/api/kill-switch` (the registry state now, and the evidence); `curl -s -X POST $AGENT/api/kill-switch/run` repeats the refused calls; `curl -s -X POST $AGENT/api/settlements -H 'content-type: application/json' -d '{"invoiceId":"DP-18b5d29c-bc30-4697-8df7-2f17b0033918"}'` answers `403 settlement_gate_seller_badge`; offline: `node --test test/crosschain-pq.test.js` |
| The operator can stop it | The kill-switch drill above, and its audit entries `agent.halted`, `payment.refused_halted`, `agent.resumed` |
| Settlement only after every identity gate, only to CIS-8-bound wallets | `node --test test/crosschain-pq.test.js`; live: `curl -s $AGENT/api/settlements/gates/<invoice>`; a settlement's legs and signatures: `/api/settlements/<id>/verify` |
| The Base settlement is real and happens once per payment | the `Settlement` event of [`0xf9f0e7b6…59fb7a`](https://sepolia.basescan.org/tx/0xf9f0e7b6e9b0f488a7c9170d57a17e26e0e6d0ec4ff97b29808542c0f559fb7a); `settled(keccak256(memo))` on the token; the verified source on Sourcify; `scripts/verify.mjs` reads the event from a public Base Sepolia node |
| Another team's guard agrees about our seller | [docs/proof/veriflow-checks-dallopay.json](proof/veriflow-checks-dallopay.json): VeriFlow's hosted `check_seller` on a live DalloPay invoice, six checks, all pass |
| Receipts and anchors are signed post-quantum, against the chain | `curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify.mjs \| node --input-type=module -` (OpenSSL ML-DSA-65, public RPCs only) |
| The guard on other teams' sellers | `curl -s -X POST $AGENT/api/interop/check -H 'content-type: application/json' -d '{"url":"https://cleartopay-concordium.vercel.app/api/preclear?order=2"}'` |
| One receipt is a leaf under a Merkle root on chain | `node scripts/verify-proof.mjs <invoice id>`, or the **Prove & verify inclusion** button on the demo page (the browser reads the anchor from the wallet-proxy itself) |
| Any x402 seller, including a production one on Concordium mainnet | `npx github:Xx1132/dallopay-concordium-agent check <url>`; recorded run against x402 Doctor (#5120): [docs/proof/x402-doctor-interop.json](proof/x402-doctor-interop.json) |
| The served agent card is, byte for byte, the one anchored on chain | `npx github:Xx1132/dallopay-concordium-agent card 1776`; CI job `guard` on every push and every 6 hours |

## x402 Doctor verdict and own-wallet flows (December 8, 2026)

| Step | Transaction / record |
| --- | --- |
| x402 Doctor's Concordium seller check of `/x402/pay`: badge `verified` (every payTo `verified-wallet`), seller proof `verified` (adult, id-document-valid, outside-embargo) | [proof/x402-doctor-interop.json](proof/x402-doctor-interop.json) · live: [`/api/x402-doctor`](https://dallopay-concordium-agent.nanna5934.workers.dev/api/x402-doctor) |
| The seller proof (Web3 ID presentation from account A's own credential, Concordium Test IDP identity, no attribute revealed) | [proof/concordium-seller-proof.json](proof/concordium-seller-proof.json) |
| Own-wallet payment over x402: 0.1 CCD transfer with memo, presented by hash at the x402 URL, HTTP 200 | [`7a117a85…841430`](https://ccdexplorer.io/testnet/transaction/7a117a85bc427bb7e2a23b2eb23b68f58cb489a400e9433df0d47f830e841430) |
| CIS-8004 `register` of test agent #2026 with the SHA-256 of the card served for that account; x402-guard PASS | [`d7e3125b…a94bf1`](https://ccdexplorer.io/testnet/transaction/d7e3125bbfe75524dc7f394e29227708d96d4523a11844b4f1eef690d9a94bf1) |
| `setAgentURI` on the same agent; x402-guard PASS | [`080546c2…76b314`](https://ccdexplorer.io/testnet/transaction/080546c273cf3504222a7eabc0ab6357933a0ebf41e261ba632446907f76b314) |

The own-wallet flows were signed by our account B (`4BMJ…kpq7F`) standing in for a judge's wallet: the same
transactions the page asks Concordium Wallet for Web to sign, then the same live API calls
([proof/wallet-flows.json](proof/wallet-flows.json)).

## x402-guard, Merkle inclusion proof and production interop (December 8, 2026)

| Step | Transaction / record |
| --- | --- |
| Inclusion proof of the receipt of invoice `DP-df8f0cc2-e6f1-4bc3-be8c-e105bcad3663` (the payment in the demo video): audit entry #325, leaf 324 of 325, nine sibling hashes | [proof/merkle-inclusion-proof.json](proof/merkle-inclusion-proof.json) · `node scripts/verify-proof.mjs docs/proof/merkle-inclusion-proof.json` |
| The anchor whose RegisterData bytes carry that Merkle root | [`16e8e482…60154e`](https://ccdexplorer.io/testnet/transaction/16e8e482a2e0a7cbd79bce8357733fad186ac9700b84b43f8b3511be2f60154e) |
| x402-guard on x402 Doctor (production; agent #5120 in the Concordium mainnet registry `<10082,0>`): PASS. Card bytes `5c5ea65f…60dab` equal the on-chain hash; Base payTo `0x6B0F…5F25` is the address of the key its badge binds in CIS-8 `<10081,0>` | [proof/x402-doctor-interop.json](proof/x402-doctor-interop.json) |
| x402 Doctor's own free checks of a live DalloPay invoice: payee check pass, badge valid, quick check 0 failures and 3 warnings | same file |
| The repository's own GitHub Action on the live agent (card bytes = on-chain hash for #1776; x402-guard on a fresh invoice), all three CI jobs green | [run 48047649316](https://github.com/Xx1132/dallopay-concordium-agent/actions/runs/48047649316) |

Nothing in this section was paid, and no mainnet transaction was sent: the mainnet registry was only read.

## Transactions (December 7, 2026 UTC)

Accounts. A, B and C come from one testnet-only identity issued by the Test IDP; D comes from a second, separate one (its own seed phrase and identity object), so the buyer and the seller of the live demo do not share an identity:

| Role | Account |
| --- | --- |
| Merchant A: badge #1776 owner, invoice recipient, CIS-8 owner | [`3adrt6QK…5xxPe`](https://ccdexplorer.io/testnet/account/3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe) |
| Payer B, buyer agent #1981 (pays 0 CCD in fees; the demo's buyer until December 8) | [`4BMJMoLj…kpq7F`](https://ccdexplorer.io/testnet/account/4BMJMoLjEJYSQWx45176iYrGiRYqrGwnpsd4pJvo47jo8kpq7F) |
| Payer D, buyer agent #2008, second identity (the live demo's buyer; its ZK proofs come from this identity) | [`36FGWWTN…tfesz`](https://ccdexplorer.io/testnet/account/36FGWWTNPzYMUPpvXpNCPaSU3NBqkvFUcdSe5P4ZvQC34tfesz) |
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
| x402 payment where both agents checked each other: buyer #1981 checked seller #1776 before signing, the invoice required the buyer's badge and the seller verified it before settlement ([record](proof/two-way-badge-x402.json)) | [`6aceba62…cb7a2e`](https://ccdexplorer.io/testnet/transaction/6aceba622b576b064408f59678d2f4c3a2944e0f40d156acc952e6b43ecb7a2e) |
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

### Cross-chain settlement, ecosystem interop and post-quantum (December 8, 2026)

| Step | Transaction / record |
| --- | --- |
| ML-DSA-65 + Ed25519 attestation keys pinned on chain (`RegisterData`: `dallopay:pqkey:v1:ML-DSA-65:2f739c7f…`) | [`ecd22d60…883b35`](https://ccdexplorer.io/testnet/transaction/ecd22d601ae361c59608fba5e0e6fce240827de64d35b72caafa58531d883b35) |
| Audit anchor signed with ML-DSA-65 (`/api/audit/anchors/{tx}` → `matches: true`, `postQuantum.verified: true`) | [`41bfe3e7…887926`](https://ccdexplorer.io/testnet/transaction/41bfe3e7bf0a30c0d5431f22bfa1722bb1a6ec4e8ae27effc5f2b76b54887926) |
| Base Sepolia setup, one sponsored user operation: treasury account `0xc48955ba94d9d926295ee1d8bef519dc89b477cb` and token `0x3b00e7e43ab26a6a6d3e1425dcc5a5f2fbdc428a` deployed (source verified on [Sourcify](https://sourcify.dev/server/v2/contract/84532/0x3b00e7e43ab26a6a6d3e1425dcc5a5f2fbdc428a), exact match) | [`0x2cec3313…ab9ce0`](https://sepolia.basescan.org/tx/0x2cec3313961adea84fac55de3d1d9f4e3072c8b7dffcfc9b3c3b3f4f95ab9ce0) |
| Second identity: account D created from its own seed phrase and Test IDP identity object; allow-listed for EUDemo through its own EU-nationality proof; registered as buyer agent **#2008** and its card anchored (official `badge-check`: Active, hash matches) | [`31b317ab…41b70b`](https://ccdexplorer.io/testnet/transaction/31b317abbfb30edacf703effff12c7b081e5a3f8e8b53113922970c10141b70b) · [`63418c1d…3fb217`](https://ccdexplorer.io/testnet/transaction/63418c1d10fb890a5f878168545709ee26123dd2b780432bd7ed338ce53fb217) · [`8d287119…c5bb45`](https://ccdexplorer.io/testnet/transaction/8d2871191adc731e75743c98f3e5dda2f882aec270406e992bb5af855dc5bb45) · [`2ef46b5d…7a9ec0`](https://ccdexplorer.io/testnet/transaction/2ef46b5dbce8f1cc38dfd543c8662c9fbf66417a9b5600d3f11eeb7a6d7a9ec0) |
| Settlement run from the demo page's main button (42 s): Verify & Access result for buyer #2008, proved from the buyer's own identity | [`dea7f1ff…60c53e`](https://ccdexplorer.io/testnet/transaction/dea7f1ff346fba9b43b2d60963d683a181fff0bd8c6f9acebc873d045360c53e) |
| Settlement run: x402 payment of 0.25 EUDemo (PLT) by #2008, invoice requiring its badge and the ZK proof | [`567858eb…4e88be`](https://ccdexplorer.io/testnet/transaction/567858eb76d4b0edfe26f1de9fde1b264ed8f7d917f300780f8bffcbb24e88be) |
| **Settlement on Base Sepolia:** the invoice quoted at $0.2715725 (EUR/USD 1.08629, median of Kraken and Coinbase) → 0.271572 tDUSD credited to the CIS-8-bound address `0x0A61334A…67A9db`, memo names the Concordium transaction, gas sponsored | [`0xf9f0e7b6…59fb7a`](https://sepolia.basescan.org/tx/0xf9f0e7b6e9b0f488a7c9170d57a17e26e0e6d0ec4ff97b29808542c0f559fb7a) |
| **Settlement on Solana devnet:** 0.0045247 SOL (the same USD value at SOL/USD 60.02) to the CIS-8-bound address `5sWN5mTH…Qs9aGL`, memo names the Concordium transaction; submitted and read back by the agent | [`4MWnix4D…PBPRes`](https://explorer.solana.com/tx/4MWnix4Db8Kinc2A83bjiYr8hCRrAFiHMWyfokQF98Jsg8bvY2PD1uPGrt7PQzf1X32Vg8SbAzP8AN2VnGPBPRes?cluster=devnet) |
| Its receipt `DS-c4437bd8…` (every gate true, quote and catalog recorded, both legs settled, ML-DSA-65 + Ed25519 verified) | [JSON](https://dallopay-concordium-agent.nanna5934.workers.dev/api/settlements/DS-c4437bd8-5e4b-4d87-8b1c-987f450a530c) · [verify](https://dallopay-concordium-agent.nanna5934.workers.dev/api/settlements/DS-c4437bd8-5e4b-4d87-8b1c-987f450a530c/verify) |
| Other teams' tools on our seller: VeriFlow's hosted guard passes every check ([record](proof/veriflow-checks-dallopay.json)); vet402's free check answers badge `go` ([record](proof/vet402-checks-dallopay.json)) | — |
| Fail-closed live: the same flow without the ZK proof → `403 settlement_gate_zk_age_18`, nothing sent | invoice `DP-50d79564…`, payment [`1b71a8de…04e60b`](https://ccdexplorer.io/testnet/transaction/1b71a8dee25e4477cd61468c3536490667fd3cff38e1fb51e8f1d51eaa04e60b) |

Buyer agent #1981 against other teams' live x402 sellers ([`docs/proof/ecosystem-interop.json`](proof/ecosystem-interop.json); the list of sellers follows VeriFlow's 5 December census, each re-checked live):

| Seller | Agent | Guard | Result |
| --- | --- | --- | --- |
| Clear to Pay `/api/preclear` | #1287 | pass | **paid** 0.01 CCD, sponsored by the seller, delivered: [`6b5f7841…9a4447`](https://ccdexplorer.io/testnet/transaction/6b5f7841a95a8acebb9a9ffd76d4ce3679249d4c77360a419eb81a924d9a4447) |
| MainsMarker `/x402/review` | #990 | pass | **paid** 0.5 CCD, review delivered: [`65c58e26…2845bc`](https://ccdexplorer.io/testnet/transaction/65c58e26195e6399bea6b3d34c5c2d160ee7ee5cadfdc1bd5308ac48b32845bc) |
| Oracle Scout evidence pack | #1253 | pass | **paid** 2 CCD, pack delivered: [`fef1723a…642e79`](https://ccdexplorer.io/testnet/transaction/fef1723a32d0e2247e90bbe0eb89ac7fdac30bd09c23fb12c956712344642e79) |
| VeriFlow `/signal/BTC` | #1313 | pass | not paid: VeriFlow's seller asks for a buyer eligibility proof we do not present (`buyer_proof_required`); no transaction |
| vet402 `/judge` | #1268 | **refused** | `payTo` `3ZXiUAM8…` is not agent #1268's wallet `3spmVDgX…` |
| vet402 S3 (built to take payment and deliver nothing) | #1268 | **refused** | `payTo` `4not6An1…` is not the agent's wallet |
| PayOnce `check_payee` | — | **refused** | no agent card at the seller's origin naming a CIS-8004 agent |
| APIX Verifier | — | **refused** | agent card HTTP 404 |
| Kira Verified | — | **refused** | HTTP 402 without an x402 v2 `PAYMENT-REQUIRED` header |
| ProxID | — | **refused** | `PAYMENT-REQUIRED` is not base64 x402 v2 JSON |

For this recorded run the buyer's per-purchase cap was raised from the demo's 0.05 CCD to 2 CCD (in the
record); the guard and the refusals are the same code the live page runs. The earlier PayOnce payment
below predates this guard.

How the legs move. Base Sepolia needs no funds and no key from anyone else: the user operation goes
through public bundlers and Base's public Sepolia paymaster, and the Worker reads the token's
`Settlement` event back from the chain before it calls the leg settled. tDUSD is a test token with no
value; the amount is the invoice's USD value at the recorded quote. On Solana the treasury holds devnet
SOL from the public faucet. The agent signs the transfer first (the transaction id is its signature, so
the signed receipt names it before broadcast), then submits it and reads it back when a public devnet
node answers the Worker; public nodes often refuse or rate-limit Cloudflare addresses, and then the page
submits the same bytes from the browser and `POST /api/settlements/{id}/confirm` has the agent read the
transfer back and sign a confirmation. A leg is called settled only after it was read back from the chain.

### Badge kill switch, and the run shown in demo video v2 (December 8, 2026)

| Step | Transaction / record |
| --- | --- |
| Test seller (kill-switch canary) registered as CIS-8004 agent **#2012** by the account that owns #1776, card anchored | [`aea312a1…83793c`](https://ccdexplorer.io/testnet/transaction/aea312a12c16ea001b5ecfa9a093909ecdf2b89aceb9b6223fe6d7397583793c) |
| While Active: x402 payment of 0.25 EUDemo by buyer #2008, with its ZK age proof | [`3d85437e…45a0af`](https://ccdexplorer.io/testnet/transaction/3d85437e1925a8f594d255c9b61673edd6cad30a1cc296dabced46c2af45a0af) |
| While Active: that payment settled on Base Sepolia and on Solana devnet | [`0x95357c…fc03fa`](https://sepolia.basescan.org/tx/0x95357cc9c341a53d27f4d3ffb889b14efa4795b7c6425fac245d9d55e6fc03fa) · [`4zqiVopt…MWQuM7`](https://explorer.solana.com/tx/4zqiVoptt4UQEgqFdtr18X3qx6vPfFwi5kdh5GXsXXWtEFGm3Uu2RyGor4m9WdgnKkFhSiMD6gc1kEinJ4MWQuM7?cluster=devnet) |
| While Active: a second payment by the same buyer, final on Concordium, not yet settled | [`92a66308…7cfc2d`](https://ccdexplorer.io/testnet/transaction/92a66308932d60891b30a39342df0b8e385c07f7e9a8e3620e945758777cfc2d) |
| **The owner revokes badge #2012** (CIS-8004 `revoke`, 08:08:37 UTC) | [`638bee98…93e43f`](https://ccdexplorer.io/testnet/transaction/638bee989ac2ebdf0e6e1a8da37327c9d578856a6a7cfc6ea6d4b2ca2f93e43f) |
| 6 s later, live: new invoice `403 guard_badge_active` (audit #292), x402 offer of an open invoice `403 guard_badge_active` (audit #293), settlement of the second payment `403 settlement_gate_seller_badge` (audit #295); no Base or Solana transaction signed | [docs/proof/kill-switch.json](proof/kill-switch.json) · live: `curl -s $AGENT/api/kill-switch` |
| Run recorded in demo video v2 (seller #1776, buyer #2008): x402 payment, ZK result | [`4c0a0670…4155bc`](https://ccdexplorer.io/testnet/transaction/4c0a067026f93865ce87299231b73d744a6220bba20d529afbb67ccbd94155bc) · [`bfef3f0d…c52e15`](https://ccdexplorer.io/testnet/transaction/bfef3f0dfc7b2621623a7fc0c0fc98e6b0bc21bd42ee70f3f2dea7a82fc52e15) |
| Its settlement: $0.2714525 → 0.271452 tDUSD on Base Sepolia, 0.004566832 SOL on Solana devnet; receipt `DS-b486f6d5-4431-4e2a-8d10-0d16f1d62ed7` | [`0x3bcd9d…1120d8`](https://sepolia.basescan.org/tx/0x3bcd9ddf52ba408f841246b999279f4d67e1cfc170d96eed804703e9221120d8) · [`nPNcc2QJ…zgEzvr`](https://explorer.solana.com/tx/nPNcc2QJ7UmCpCwS3KghzmpXq4uwDS1r8gJjNWHLiCYoW895EJQhEip39CMtMe7o6wUAafD6qiVVdfph4zgEzvr?cluster=devnet) |

### Anti-replay paywall, audit evidence export and the run shown in the demo video (December 8, 2026)

| Step | Transaction / record |
| --- | --- |
| The payment the replay demo reuses: 0.01 CCD from a wallet, settled invoice `DP-debd1809-fb09-4418-83d1-29eac9510bdf` at 07:03:26 UTC | [`47613796…73043b`](https://ccdexplorer.io/testnet/transaction/47613796002382c003058a6b83aed5cf9bd8fe95712dc8bb54e69ffdd773043b) |
| Replay of that transaction hash on fresh invoice `DP-96b329f3-f8cf-4e19-9b02-d568008a0b24`: `402 payment_replayed` (audit #332, no chain read) | [docs/proof/replay-attack.json](proof/replay-attack.json) |
| The buyer agent signs 9999 microCCD for that 10000 microCCD invoice: `402 payment_insufficient_amount` (audit #333); it signs 10000 to another account: `402 payment_wrong_recipient` (audit #334). Nothing sponsored, nothing submitted, invoice still OPEN | same file |
| Audit evidence bundle exported in the video: 336 entries, 50 anchors, latest anchor covers entries 1…328 | [docs/proof/audit-evidence-bundle-seq336.json](proof/audit-evidence-bundle-seq336.json) · anchor [`eca27bc1…120136`](https://ccdexplorer.io/testnet/transaction/eca27bc11cb74a60e6d8b95598a31364579424b66e5441ab5b59f12204120136) |
| `node scripts/verify-audit.mjs docs/proof/audit-evidence-bundle-seq336.json`: 14 checks, all pass (hash chain, Merkle root, signed manifest with ML-DSA-65 by OpenSSL, 50 of 50 anchors decode to their log prefix, 12 newest anchors re-read from the wallet-proxy) | run it |
| Run recorded in the demo video (seller #1776, buyer #2008): x402 payment of 0.25 EUDemo, ZK result | [`f1c8e62a…d7f742`](https://ccdexplorer.io/testnet/transaction/f1c8e62ae7d2bcfd363c5cf09ab3a2fca4451a5279a1e7f113be4bfaf5d7f742) · [`bb50ec28…a6e400`](https://ccdexplorer.io/testnet/transaction/bb50ec28f07f654ae664df69d02785d43c0491d629b6912ac176e5164aa6e400) |
| Its settlement: $0.27118 → 0.27118 tDUSD on Base Sepolia, 0.004542378 SOL on Solana devnet; receipt `DS-ddb65b5c-d3a7-4498-adb2-cd14b5d2cc16` | [`0x381d1e…9deaf6`](https://sepolia.basescan.org/tx/0x381d1eda9c5227f067d17a8b6f4858013b93033ad153edbc28a0c4fb729deaf6) · [`2waugbir…goCgfr`](https://explorer.solana.com/tx/2waugbircGaLWz8hAo6sy7zmiZgs7Nqick8VqEwCqAC67Tf8Ta6X7UyvUG8vjxP2iP1cm7uWVVFh8C1xfggoCgfr?cluster=devnet) |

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
The full exchange is in [`docs/proof/interop-payonce-x402.json`](proof/interop-payonce-x402.json).
PayOnce answered `UNVERIFIED` for merchant A, correctly: A is backed by a personal Test IDP identity
and has not bound a name in PayOnce's payee book.

Notes. The sample accounts on this page are DalloPay's own test accounts (two test identities); the ZK proofs come from the buyer's
testnet identity, and the Concordium Wallet for Web buttons ask the extension when it is
installed. Anyone can pay an invoice from their own wallet (below).
