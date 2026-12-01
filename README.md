# DalloPay Aevum Invoices

A merchant issues a tUSD8 invoice on QDay Aevum and shares a link. The payer sees the exact merchant, token amount and expiry, pays from their own wallet and can give the merchant a receipt that matches one invoice. A merchant cannot mark their own invoice paid. The two roles model a freelance studio billing a customer for a digital order.

## Try the prototype

[Open the browser demo](https://raw.githack.com/Xx1132/dallopay-concordium-agent/aevum-builder-challenge-1/demo/index.html). The source of this Aevum project is isolated on the `aevum-builder-challenge-1` branch. Use **View sample** for a wallet-free replay.

Install Node 20+ and run from the repository root:

```sh
npm ci
npm test
npm start
```

Open http://127.0.0.1:4173. **View sample** shows a 1.25 tUSD8 invoice that the build executed on a deterministic local EVM. **Check live network** independently checks QDay’s live chain and the official token. The normal checkout always uses Aevum chain 44005.

For a live run, both wallets need testnet tQDAY for gas, and the payer needs tUSD8. Open the [official faucet](https://faucet.qday.info/en). Its live eligibility controls can restrict new addresses or require a human check. The [organizer FAQ](https://qday.io/builder-challenge) also documents a verified Discord faucet. Use any previously deployed registry from this exact build, or press **Deploy a registry** to create one from the merchant’s wallet.

1. As merchant, enter a unique reference, for example `STUDIO-104`, an amount such as `1.25`, and a payment window. Confirm issuance in the wallet and copy the invoice link.
2. Open that link using a different wallet. Review the registry, merchant, amount, expiry and invoice ID. Click **Review and pay** and sign the exact-amount approval if required, followed by the settlement.
3. Open the same link again. The registry supplies payer, paid block and status. The UI looks up the matching settlement event at that block and links to its explorer transaction. A retry cannot collect twice. If the wallet declined the settlement after approving, that allowance remains and the payer can revoke it in their wallet.

## Network and evidence

| Setting | Value |
| --- | --- |
| Chain ID | 44005 (0xabe5) |
| Native gas | tQDAY |
| RPC | https://rpc-test.qday.info |
| Token | 0x456569838f1d43009A91ebA4263147Afd7233483 (6 decimals) |
| Explorer | https://explorer-test.qday.info |

`npm run check:aevum` queries a single block for token bytecode and ERC-20 decimals in addition to checking the chain ID. On Node 24 behind an HTTP proxy, set `NODE_USE_ENV_PROXY=1`. A read-only check against block **4,570,415** returned chain **44005**, deployed token bytecode and **6** decimals on 2026-12-01. A deployed InvoiceBook address, confirmed Aevum payment transaction and explorer verification still need to be attached for the competition submission. Sample receipt hashes from chain 31337 belong only to the local run.

## Architecture

- `contracts/InvoiceBook.sol` exposes `issue(referenceHash, amount, expiresAt)` and `pay(invoiceId)`. Each invoice ID is the hash of ABI-encoded merchant and reference hash. The merchant owns the receiving address. Token and amount become fixed at issue. A successful payment transfers from payer to merchant and records the payer and block together, emitting a matching settlement event.
- `web/app.js` handles EIP-1193 wallet connection, chain switching, verified registry selection, exact allowances, issuance, checkout and read-only receipts. The link carries registry and invoice ID. A runtime bytecode hash pins accepted registry implementations to this build. Anyone may deploy the public contract. A payer should check the merchant address against their order before signing.
- `scripts/build.mjs` compiles Solidity 0.8.30, optimizer 200, Paris EVM, and bundles the interface with ethers and esbuild. Each build runs an actual local payment to create the read-only sample. Static output in `dist/` can be served with any HTTPS static host. There is no account database or signing backend.
- `test/invoice.test.mjs` executes the compiled bytecode in Ganache with a test token fixture installed at the canonical token address. Eleven behavior cases cover the token, immutable terms, input validation, merchant-bound references, unknown invoices, self-payment, insufficient allowance, mined transfer failure rollback, matching receipt, duplicate settlement and expiry.

## Contract source verification

The browser deploys the compiled bytecode with no constructor arguments. In the Aevum explorer’s contract verification form, select Solidity Standard JSON, compiler `v0.8.30+commit.73712a01`, MIT license, and contract `contracts/InvoiceBook.sol:InvoiceBook`. Upload `dist/InvoiceBook.standard.json`, generated from this repository. Record the explorer URL for the verified source. The browser bytecode check and the explorer’s public verification are distinct.

## Submission demo

Open the live network check, show the merchant invoice, then use the payer’s link to show the exact amount and recipient. Approve and pay on Aevum. Open the receipt’s payment transaction and show one matching `Settled` event. Save the explorer URLs for the release. Once made, payments go directly to the merchant. Refunds require a separate transfer. The official deadline is **2026-12-11 08:00 UTC (17:00 KST)**. The organizer requires one member of each finalist team to attend the live demo on **2026-12-15 06:00 UTC (15:00 KST)**.

## Sources and licensing

- [QDay challenge rules](https://qday.io/builder-challenge)
- [QDay official addresses and RPC](https://qday.io/official-links)
- [QDay token reference](https://wiki.qday.info/Knowledge/reference/tokens)

Original application and contract code are MIT licensed. Direct dependencies ethers, esbuild, ganache and solc-js use MIT. See `NOTICE.md` for the browser bundle’s dependency notices. The development toolchain remains distributed by npm with its individual licenses.
