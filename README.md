# DalloPay Trusted Invoice Agent

A merchant's assistant needs to answer two questions before it marks an order paid. Who owns the receiving account, and which invoice did the customer pay? This agent resolves a CIS-8004 badge to its registered owner, creates a uniquely referenced test CCD invoice, and checks a finalized Concordium transfer against that invoice. An assistant can call four MCP tools over stdio. A human can run the same operations from a terminal.

## Run

Use Node.js 22.13 or newer and npm (the ledger uses the built-in `node:sqlite`, which is enabled by default from 22.13; on Node 22.11 and earlier the tests stop with `ERR_UNKNOWN_BUILTIN_MODULE: node:sqlite`). The live mode needs outbound HTTPS to the Concordium badge service and TLS gRPC to grpc.testnet.concordium.com on port 20000.

```sh
npm ci
npm test
npm run demo
npm run agent -- network
```

The offline demo injects an explicitly simulated transfer into the production matching logic. CLI and MCP commands always query the live services. Testnet CCD is the supported asset. There is no signing key, payment relay or mainnet mode in this application.

## Make a testnet payment

1. Create a Concordium Testnet identity and account in the wallet. Register a DalloPay merchant agent on the official registry, select testnet and use the DalloPay account as owner. Register with a public preliminary card, then embed the official resolver’s badge extension into the hosted card and use the registry’s Set Agent URI operation to re-anchor the final bytes. Start from [public/agent-card.json](public/agent-card.json). It is an unregistered draft until the badge is issued. Prefer a commit-pinned raw HTTPS URL when anchoring the final card.
2. Use the new merchant badge in the commands below. The verifier checks the official registry contract, testnet, active badge status, ownership and published card hash. Issuance picks the registered owner as the receiver. Copy the returned recipient and exact memo text from the invoice.
3. With a **different** funded testnet account, send the exact native test CCD amount in a Concordium wallet that supports a public text memo. Paste the reference verbatim as a text memo. For SDK wallets, the JSON output also supplies the exact CBOR-encoded memo hex. Sign in the wallet. Save the transaction hash.
4. Check the transfer after finalization. The agent pins the node genesis and requires a successful transfer-with-memo whose hash, recipient, amount and encoded memo all match. Retrieve the same reference again to obtain the persistent receipt and its CCDExplorer transaction URL.

```sh
npm run agent -- badge <merchant-badge>
npm run agent -- issue <merchant-badge> 1.25
npm run agent -- verify <DP-reference> <transaction-hash>
npm run agent -- show <DP-reference>
```

## Architecture

| Entry point | Role |
| --- | --- |
| src/mcp.js | Offers verify_merchant, issue_invoice, get_invoice and verify_payment to an MCP client over stdio. |
| src/cli.js | Issues invoices, prints wallet instructions, verifies finalized transfers and retrieves receipts. |
| src/network.js | Calls the official check-badge REST endpoint, checks the testnet CIS-8004 registry at 12802.0, pins the gRPC genesis hash, and reads finalized transaction summaries using the Concordium SDK. |
| src/invoices.js | Generates a unique public memo, stores exact microCCD integers as decimal text, and atomically assigns each finalized transfer hash to at most one invoice. |

Run an MCP host with command `node` and argument `/absolute/path/to/src/mcp.js`. Set `DALLO_LEDGER` to an absolute database path shared with the CLI if needed. Default storage is invoices.sqlite in the current directory. Historical paid receipts preserve the original evidence. Open invoices require the owner to still match at reconciliation. Failed verification leaves the invoice open for another attempt.

## Recorded checks and submission status

On December 1, 2026 the live testnet node returned the configured genesis. The hosted badge service returned a valid active merchant record for the external Trace12 reference badge. That rehearsal looked records up only, and the successful settlement in `npm run demo` uses a local fixture.

On December 5, 2026 (UTC) DalloPay ran the whole flow on Concordium **testnet** with its own accounts. Every amount is test CCD. None of this is a mainnet payment or a production launch.

| Evidence | Value |
| --- | --- |
| Merchant account A (registry owner and invoice recipient) | `3adrt6QKPAHWjBE3f4GJMLmnUDyjssh5HtsXDde8Vy5Wi5xxPe` |
| Payer account B (a separate credential, not an alias of A) | `4BMJMoLjEJYSQWx45176iYrGiRYqrGwnpsd4pJvo47jo8kpq7F` |
| Agent | #1776 in the testnet CIS-8004 registry `12802,0`, registered from account A in [`ff1e9345…8eca8c`](https://ccdexplorer.io/testnet/transaction/ff1e93450c99dee66850c8cda1ac836e7574cc7a510983d44a1926371e8eca8c) |
| Final agent card | [`public/merchant-card.json` at commit `33d4b596`](https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/33d4b5961f6de4f515d229b35c429224def6b2ad/public/merchant-card.json), SHA-256 `97752b272ea749fcb83ef8b53e579b57caf504a0c3bc603edcca44d525421801` |
| Set Agent URI | [`cc6090f1…5de779`](https://ccdexplorer.io/testnet/transaction/cc6090f1a6b0e70702f0baf50138692bd1ee7cd803aae4c7f83503d5ed5de779) from account A anchors that URI and hash |
| Local checks | `npm ci`; `npm test` passed 9 of 9; `node src/cli.js network` returned testnet with the pinned genesis `4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796` |
| Badge check | `node src/cli.js badge` passed: active, published card hash equal to the on-chain metadata hash, registered owner equal to account A |
| Invoice | `DP-47a4b169-69d6-4a92-9854-aa0fdd4d216b` for 1.25 CCD (`1250000` microCCD) to account A. Its memo text is the same reference |
| Payment | Transfer with memo [`5e3d894f…08ab53`](https://ccdexplorer.io/testnet/transaction/5e3d894fba21abbf46d7916f8555a6faa87a2c521d0dc08f318d533d3408ab53) from account B, finalized in block `4fa2f927845661981dc4f74b05572527f25659ef13a9022e7d1b54fb369d46c5` (height 51,708,267, 13:01:38 UTC) |
| Receipt | `verify` and a later `show` on the same ledger both return `PAID` with the same reference, recipient, microCCD, memo text, hash, block and explorer URL |

CCDExplorer shows the payment as a successful testnet transfer of Ͼ1.250000 from account index 20369 (B) to 20368 (A) with the memo `DP-47a4b169-69d6-4a92-9854-aa0fdd4d216b`. The invoice ledger (SQLite) is not in this repository.

An earlier registration, agent #1772, came from a wallet that was lost before its card was re-anchored. It still carries the registry UI's placeholder metadata hash and is not used. Commit `bb06446` published a card for it and is superseded by `33d4b596`.

Status, as a checklist:

- [x] DalloPay-owned testnet account A, registered in the official testnet Agent Registry, with its own badge (agent #1776)
- [x] Final agent card published at a commit-pinned URL and re-anchored with Set Agent URI from account A
- [x] A finalized 1.25 CCD transfer with the invoice memo from a second testnet account B
- [x] The resulting CCDExplorer transaction link
- [x] A demo video of up to 3 minutes: [DalloPay_Concordium_Demo_20261205.mp4](https://drive.google.com/file/d/1m5_cws9QxuI2zYIjibV5nuZNFdMJUYyj/view) (2 min 24 s, 1080p, public Google Drive link)
- [x] Final submission on Encode (Checkpoint 2 saved December 5, 2026 at 23:02 KST)

## Concordium components used

| Component | Where | What it does in this project |
| --- | --- | --- |
| Agent Registry and the Verified by Concordium badge (CIS-8004, contract `12802,0` on testnet) | `src/network.js` — `readBadge`, `verifiedOwner` | Resolves a merchant badge through the official resolver, then requires: network `testnet`, the pinned chain `ccd:<genesis>`, the CIS-8004 contract at `12802,0`, a matching token address, `on_chain.status === "Active"`, the published card fetched, its SHA-256 equal to the on-chain metadata hash, and the on-chain owner equal to the account that receives the payment. Every check must pass; otherwise no invoice is issued. |
| Registry ownership as the payee | `src/cli.js`, `src/mcp.js` (`issue_invoice`) | The invoice recipient is the badge's registered owner account. The caller cannot pass in a different address. |
| Finalized native CCD transfer with a public memo | `src/network.js` — `nodeClient`, `checkNetwork`, `normalizeTransfer` | Pins the node genesis, then requires a Finalized `TransferWithMemo` whose hash, sender, recipient, `microCcdAmount` and CBOR-encoded memo all match the open invoice before it writes a paid receipt. |
| MCP server over stdio | `src/mcp.js` | Four tools — `verify_merchant`, `issue_invoice`, `get_invoice`, `verify_payment` — so an assistant can run the whole flow without a browser. |

Deliberately not used, so the submission does not overstate the integration: x402, Protocol-Level
Tokens, sponsored transactions, Concordium ID / Verify and Access, and the hosted Agent Registry MCP
server. The badge lookup uses the registry's public REST resolver directly; this project's own MCP
server is what an assistant calls.

## Path to mainnet

1. **Pilot on testnet with one merchant.** Register one real merchant account, have it issue two
   same-value invoices, pay one, and let the merchant match the receipt independently while the
   second invoice stays open. That is the decision the agent exists to support.
2. **Pin a mainnet configuration.** A separate network profile with the mainnet genesis hash, the
   mainnet CIS-8004 registry address and the mainnet badge resolver. The current code pins the
   testnet genesis and `12802,0`; mainnet values must be verified from the official registry config
   before any payment is trusted.
3. **Onboard a mainnet merchant.** A mainnet Concordium identity for the merchant (via the ID App) and
   a mainnet badge owned by the merchant's account. The badge is what proves a verified human stands
   behind the receiving account.
4. **Operate it.** Authenticated multi-merchant hosting (today there is one ledger file per
   deployment), durable invoice storage with backups, per-merchant keys or sponsored fees instead of
   the payer's own CCD for fees, and retention rules for invoice and payment records.
5. **Tokens and compliance.** Stablecoin support needs Protocol-Level Token event validation rather
   than native CCD amounts, and an audit trail shaped for EU AI Act record keeping (Article 12).
   Protocol-Level Locks, once they ship, are the natural bound on what an agent may spend.

For the pilot, onboard one DalloPay merchant on testnet, match a payment from a second account, and have the merchant retrieve the same receipt independently.

## References

- [Concordium hackathon rules and required submission evidence](https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club)
- [Official testnet registry](https://testnet-agent-registry.concordium.com/dashboard)
- [Concordium badge verification standard](https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html)
- [Official registry environment configuration](https://agent-registry.concordium.com/config.js)
- [Public testnet node setup](https://docs.concordium.com/en/mainnet/tools/transactions.html)
- [Request test CCD](https://docs.concordium.com/en/mainnet/tutorials/plt/request-ccd.html)
