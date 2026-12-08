# x402-guard

Check an x402 seller before an agent pays it. One file, no dependencies, read-only: it never signs and
never pays.

```sh
npx github:Xx1132/dallopay-concordium-agent check <url>
npx github:Xx1132/dallopay-concordium-agent card <agentId> [--network testnet|mainnet]

# or with nothing installed
curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/packages/guard/x402-guard.mjs \
  | node --input-type=module - check <url>
```

Node 20+, Cloudflare Workers and browsers (it uses `fetch` and WebCrypto only).

## What it checks

`check <url>` asks the endpoint for its payment terms and then asks Concordium who the seller is.

| Check | Fails when |
| --- | --- |
| `http_402` | The endpoint does not answer HTTP 402 |
| `x402_v2` | There is no `PAYMENT-REQUIRED` header with x402 v2 payment options |
| `agent_card` | No agent card at `/.well-known/agent-card.json` of the seller's origin |
| `card_names_agent` | The card names no agent in an official Concordium CIS-8004 registry (testnet `<12802,0>`, mainnet `<10082,0>`) |
| `badge_official` | The badge token does not decode to that registry contract and agent id |
| `badge_active` | The badge is not `Active` (for example revoked) |
| `card_hash_on_chain` | SHA-256 of the card bytes served now differs from the `metadata_hash` on chain. One byte is enough |
| `payto_vouched` | No payment option pays an address the registry vouches for |
| `payto_no_mismatch` | An option on a network the badge binds an address for pays a different address |
| `policy_max_amount` | With `--max-amount`: no vouched option is within the cap |

An address is vouched for when it is the agent's wallet (a Concordium option on the badge's own network),
or the address of the secp256k1 key the badge binds in CIS-8 (an EVM option on that key's network).
Options on other networks are listed as `unbound` and reported as a warning: pay a vouched option.

`card <agentId>` is the hash check on its own: the bytes at the agent's `agent_uri` (or `--url`) against
the on-chain hash.

Exit code `0` PASS, `1` FAIL, `2` usage or network error. `--json` prints the full result; `--output <file>`
also writes it to a file.

## Library

```js
import { checkEndpoint, checkCard, vouch, evmAddress, decodeBadge } from './x402-guard.mjs'

const r = await checkEndpoint('https://seller.example/paid', {method: 'GET', maxAmount: '1000000'})
r.verdict      // 'PASS' | 'FAIL'
r.code         // id of the first failed check, or null
r.agent        // {agentId, network, registry, badge, status, owner, agentWallet, metadataHash, externalKey}
r.card         // {url, sha256, bytes, matchesOnChain}
r.options      // every payment option with state: 'vouched' | 'mismatch' | 'unbound' | 'unverified'
r.payable      // the vouched options
r.checks       // [{id, label, pass, detail}]

const c = await checkCard({agentId: 5120, network: 'mainnet'})
```

Options: `method`, `body`, `headers`, `maxAmount`, `fetch` (inject your own), `registryUrl`, `cardPath`,
`timeoutMs`. A seller-side problem is a failed check, not an exception.

## GitHub Action

```yaml
- uses: Xx1132/dallopay-concordium-agent@main
  with:
    command: card            # or check (default)
    agent-id: '1776'
    network: testnet
- uses: Xx1132/dallopay-concordium-agent@main
  with:
    url: https://your-service.example/paid
    max-amount: '1000000'
    fail-on-fail: 'true'     # 'false' to report only
```

Outputs `verdict`, `code`, `report`. The step summary shows the full report. The runner needs Node 20+
(present on GitHub-hosted runners).

## Trust and limits

- Chain facts come from Concordium's hosted Agent Registry (`agent_of`) over HTTPS. The tool does not run
  a node. Point `registryUrl` at another deployment of the registry service if you run one.
- The mainnet registry addresses are the ones that service returns for mainnet agents. The tool reads
  mainnet; it sends nothing to any chain.
- It checks who is paid, not whether the service delivers after payment.
- Not published to npm. Install from GitHub (`npm i github:Xx1132/dallopay-concordium-agent`, then
  `import … from 'dallopay-concordium-agent/guard'`) or copy `x402-guard.mjs`.
