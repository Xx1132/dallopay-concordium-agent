# DalloPay Trusted Invoice Agent

A merchant's assistant needs to answer two questions before it marks an order paid. Who owns the receiving account, and which invoice did the customer pay? This agent resolves a CIS-8004 badge to its registered owner, creates a uniquely referenced test CCD invoice, and checks a finalized Concordium transfer against that invoice. An assistant can call four MCP tools over stdio. A human can run the same operations from a terminal.

## Run

Use Node.js 22.13 or newer and npm. The live mode needs outbound HTTPS to the Concordium badge service and TLS gRPC to grpc.testnet.concordium.com on port 20000.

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

On December 1, 2026 the live testnet node returned the configured genesis. The hosted badge service returned a valid active merchant record for the external Trace12 reference badge. The recorded live invoice query is for lookup and verification only. The illustrated successful settlement uses a local fixture. A DalloPay-owned registered badge, a signed DalloPay payment with its own CCDExplorer transaction link, and an Encode submission are pending. The included card is a starting point for registration.

For the pilot, onboard one DalloPay merchant on testnet, match a payment from a second account, and have the merchant retrieve the same receipt independently. For mainnet, introduce a separately pinned mainnet configuration and badge, validate operating limits with the merchant, add authenticated multi-merchant hosting with durable backups, and review key custody and data retention before enabling live payments. Stablecoin support would add asset-specific PLT event validation.

## References

- [Concordium hackathon rules and required submission evidence](https://www.concordium.com/article/concordium-trusted-agents-hackathon-encode-club)
- [Official testnet registry](https://testnet-agent-registry.concordium.com/dashboard)
- [Concordium badge verification standard](https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html)
- [Official registry environment configuration](https://agent-registry.concordium.com/config.js)
- [Public testnet node setup](https://docs.concordium.com/en/mainnet/tools/transactions.html)
- [Request test CCD](https://docs.concordium.com/en/mainnet/tutorials/plt/request-ccd.html)
