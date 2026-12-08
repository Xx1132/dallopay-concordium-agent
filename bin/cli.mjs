#!/usr/bin/env node
// One entry for everything a third party can check about an x402 seller or about the DalloPay agent.
//   npx github:Xx1132/dallopay-concordium-agent check <url>        guard an x402 endpoint (read-only)
//   npx github:Xx1132/dallopay-concordium-agent card <agentId>     agent card bytes vs the on-chain hash
//   npx github:Xx1132/dallopay-concordium-agent proof <id>         Merkle inclusion proof of a receipt
//   npx github:Xx1132/dallopay-concordium-agent audit [file|url]   the audit evidence bundle
//   npx github:Xx1132/dallopay-concordium-agent verify [id]        receipts, settlements and anchors
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { main as guard, VERSION } from '../packages/guard/x402-guard.mjs'

const [command, ...rest] = process.argv.slice(2)
const SCRIPTS = {proof: 'verify-proof.mjs', audit: 'verify-audit.mjs', verify: 'verify.mjs'}
if (command === 'check' || command === 'card') process.exit(await guard([command, ...rest]))
if (SCRIPTS[command]) {
  const script = fileURLToPath(new URL('../scripts/' + SCRIPTS[command], import.meta.url))
  process.exit(spawnSync(process.execPath, [script, ...rest], {stdio: 'inherit'}).status ?? 2)
}
console.log(`dallopay-concordium-agent (x402-guard ${VERSION}): read-only checks, no keys, nothing is paid

  check <url> [--method POST] [--body <json>] [--max-amount <units>] [--json]
        Guard any x402 endpoint: HTTP 402 + x402 v2, the seller's agent card, its CIS-8004 badge
        (Concordium testnet or mainnet), card bytes = on-chain hash, payTo vouched by the registry.
  card <agentId> [--network testnet|mainnet] [--url <card url>] [--json]
        The one-byte card check: SHA-256 of the served card against the on-chain metadata hash.
  proof <audit seq | DP-… invoice | DS-… settlement | tx hash> [base-url]
        Merkle inclusion proof of one audit entry or receipt against a RegisterData anchor on chain.
  audit [bundle.json | url] [--all] [--offline]
        The EU AI Act Art. 12 evidence bundle: hash chain, Merkle root, anchors, ML-DSA-65 signatures.
  verify [DS-… | DP-… | anchor tx] [base-url]
        Receipts, cross-chain settlements and anchors of the live agent, from public endpoints.

Exit code: 0 pass, 1 fail, 2 usage or network error. Node 20+ (ML-DSA-65 checks need Node 24+).`)
process.exit(command === 'help' || command === '--help' ? 0 : 2)
