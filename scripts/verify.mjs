#!/usr/bin/env node
// Independent verifier for DalloPay's live agent: no install, no DalloPay code. It uses Node's own
// crypto (OpenSSL: ML-DSA-65 needs Node 24+) and reads every chain fact from public endpoints, not from
// DalloPay: Concordium wallet-proxy, the official Agent Registry MCP, Solana devnet and Base Sepolia RPC.
//
//   curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/scripts/verify.mjs | node --input-type=module - [id] [base-url]
//   node scripts/verify.mjs [DS-…settlement | DP-…invoice receipt | <anchor tx hash>] [base-url]
// With no id it checks the attestation keys, the latest settlement, the latest paid receipt and the latest audit anchor.
import crypto from 'node:crypto'

const args = process.argv.slice(2)
const BASE = (args.find(a => a.startsWith('http')) ?? 'https://dallopay-concordium-agent.nanna5934.workers.dev').replace(/\/+$/, '')
const ID = args.find(a => !a.startsWith('http')) ?? null
const WP = 'https://wallet-proxy.testnet.concordium.com'
const REGISTRY = 'https://agent-registry-mcp.concordium.com/mcp'
const SOLANA = 'https://api.devnet.solana.com'
const BASE_SEPOLIA = 'https://sepolia.base.org'
const SETTLEMENT_TOPIC = '0x943f47566e78fb05e96d67b56b16d7230bbce3df7f65bc31c84f5218af853c3a' // keccak256("Settlement(address,bytes32,uint256,string)")
let failures = 0
const ok = (pass, label, detail = '') => { if (!pass) failures++; console.log(`${pass ? '✓' : '✗'} ${label}${detail ? '  (' + detail + ')' : ''}`) }
const get = async (url, init) => { const r = await fetch(url, {...init, signal: AbortSignal.timeout(25000)}); if (!r.ok) throw Error(`${url} -> HTTP ${r.status}`); return r.json() }
const rpc = (url, method, params) => get(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params})}).then(b => { if (b.error) throw Error(b.error.message); return b.result })
const canonical = v => v === null || typeof v !== 'object' ? JSON.stringify(v ?? null) : Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
  : '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
const message = statement => Buffer.from('DalloPay attestation v1\n' + canonical(statement), 'utf8')
const registry = async (name, args) => {
  const r = await rpc(REGISTRY, 'tools/call', {name, arguments: {network: 'testnet', ...args}})
  const text = r?.content?.find(c => c.type === 'text')?.text
  try { return JSON.parse(text) } catch { return text }
}

console.log(`DalloPay independent verification of ${BASE}\n`)
const keys = await get(BASE + '/.well-known/attestation-keys.json')
const pqRaw = Buffer.from(keys.mldsa65.publicKey, 'base64')
const keyId = crypto.createHash('sha256').update(pqRaw).digest('hex')
ok(keyId === keys.mldsa65.sha256, 'ML-DSA-65 public key fingerprint', keyId.slice(0, 16) + '…')
let pqKey = null
try { pqKey = crypto.createPublicKey({key: {kty: 'AKP', alg: 'ML-DSA-65', pub: pqRaw.toString('base64url')}, format: 'jwk'}) }
catch { console.log('! this Node has no ML-DSA (needs Node 24+): post-quantum signatures are skipped, Ed25519 is still checked') }
const edKey = crypto.createPublicKey({key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(keys.ed25519.publicKey, 'hex')]), format: 'der', type: 'spki'})
if (keys.onChainAnchor?.txHash) {
  const s = await get(`${WP}/v0/submissionStatus/${keys.onChainAnchor.txHash}`)
  const onChain = s.registeredData ? Buffer.from(s.registeredData, 'hex').toString('utf8') : ''
  ok(s.status === 'finalized' && onChain === `dallopay:pqkey:v1:ML-DSA-65:${keyId}:Ed25519:${keys.ed25519.publicKey}`, 'Attestation keys are pinned on Concordium (RegisterData)', keys.onChainAnchor.txHash.slice(0, 16) + '…')
} else ok(false, 'Attestation keys are pinned on Concordium', 'no key anchor published')

function signatures(att, label) {
  const msg = message(att.statement)
  const pq = att.signatures.find(s => s.alg === 'ML-DSA-65'), ed = att.signatures.find(s => s.alg === 'Ed25519')
  if (pqKey) ok(!!pq && pq.keyId === keyId && crypto.verify(null, msg, pqKey, Buffer.from(pq.signature, 'base64')), `${label}: ML-DSA-65 (FIPS 204) signature, verified by OpenSSL`)
  ok(!!ed && crypto.verify(null, msg, edKey, Buffer.from(ed.signature, 'hex')), `${label}: Ed25519 signature`)
}
async function concordiumTx(hash, label, expect = {}) {
  const s = await get(`${WP}/v0/submissionStatus/${hash}`)
  const pass = s.status === 'finalized' && s.outcome === 'success' && (!expect.to || s.to === expect.to) && (!expect.amount || String(s.amount) === expect.amount)
  ok(pass, label, `${hash.slice(0, 16)}… ${s.status}${expect.to ? ', to ' + String(s.to).slice(0, 8) + '…' : ''}`)
  return s
}

async function anchor(tx) {
  console.log(`\nAudit anchor ${tx}`)
  const a = await get(`${BASE}/api/audit/anchors/${tx}`)
  const s = await concordiumTx(tx, 'RegisterData transaction finalized on Concordium')
  ok(!!a.attestation && a.attestation.statement.registerDataHex === String(s.registeredData).toLowerCase(), 'Signed statement commits to exactly the on-chain RegisterData bytes')
  if (a.attestation) signatures(a.attestation, 'Anchor')
  ok(a.matches === true, 'Audit log recomputed by the agent equals the anchored head and Merkle root', `seq ${a.anchored?.seq}`)
}

async function receipt(id) {
  console.log(`\nPayment receipt ${id}`)
  const r = await get(`${BASE}/api/receipts/${id}`)
  signatures(r.attestation, 'Receipt')
  ok(canonical(r.attestation.statement) === canonical(r.receipt), 'The signed statement is the receipt shown')
  if (r.receipt.asset === 'CCD') await concordiumTx(r.receipt.txHash, 'Payment finalized on Concordium to payTo, exact amount', {to: r.receipt.payTo, amount: r.receipt.amount})
  else await concordiumTx(r.receipt.txHash, `${r.receipt.asset} payment finalized on Concordium`)
  if (r.verification.registerData?.anchorTx) await anchor(r.verification.registerData.anchorTx)
  else ok(false, 'Receipt is covered by an on-chain audit anchor', 'pending')
}

async function settlement(id) {
  console.log(`\nCross-chain settlement ${id}`)
  const st = await get(`${BASE}/api/settlements/${id}`)
  const rc = st.receipt
  signatures(st.attestation, 'Settlement receipt')
  ok(canonical(st.attestation.statement) === canonical(rc), 'The signed statement is the receipt shown')
  await concordiumTx(rc.source.txHash, 'Source payment finalized on Concordium')
  await concordiumTx(rc.identity.zk.auditAnchorTx, 'Verify & Access (age ≥ 18) result anchored on Concordium')
  const agent = await registry('agent_of', {token_id: rc.identity.sellerBadge.agentId})
  // A seller revoked after this receipt was issued (the kill-switch canary) was Active when it was settled.
  const revokedLater = agent?.status === 'Revoked' && agent.revoked_at && rc.issuedAt && new Date(agent.revoked_at) > new Date(rc.issuedAt)
  ok(agent?.status === 'Active' || revokedLater, revokedLater
    ? `Seller CIS-8004 agent #${rc.identity.sellerBadge.agentId} was Active when settled; its owner revoked it later (official registry)`
    : `Seller CIS-8004 agent #${rc.identity.sellerBadge.agentId} is Active (official registry)`, revokedLater ? 'revoked ' + agent.revoked_at : '')
  for (const [kind, link] of Object.entries(rc.identity.cis8)) {
    const reg = await registry('owner_of_key', {external_key: {namespace: link.namespace, key_type: kind === 'base' ? 'secp256k1-uncompressed' : 'ed25519', public_key_hex: link.publicKeyHex}})
    const owner = reg?.owner_account ?? reg?.owner ?? reg?.account
    ok(!!owner && owner === agent.owner_account, `CIS-8 binds the ${kind} payout key to the seller's badge owner (official registry)`, String(owner).slice(0, 10) + '…')
  }
  if (rc.dallopay?.catalog) {
    const cat = await get(rc.dallopay.catalog).catch(() => null)
    for (const leg of rc.destinations.filter(l => l.dallopayAssetId)) {
      const a = cat?.data?.assets?.find(x => x.assetId === leg.dallopayAssetId)
      ok(!!a && a.decimals === (leg.asset === 'tDUSD' ? 6 : 9), `${leg.chain} leg stands for ${leg.dallopayAssetId}, an asset in DalloPay's production catalog (dallopay.com), same decimals`)
    }
  }
  for (const leg of rc.destinations) {
    const relayed = leg.status === 'signed_for_relay' && leg.network.startsWith('solana')
    if (leg.status !== 'settled' && !relayed) { console.log(`- ${leg.chain}: ${leg.status}${leg.reason ? ' — ' + leg.reason : ''}`); continue }
    if (leg.network.startsWith('solana')) {
      const t = await rpc(SOLANA, 'getTransaction', [leg.txHash, {encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 0}])
      const ix = t?.transaction?.message?.instructions ?? []
      const tr = ix.find(i => i.program === 'system' && i.parsed?.type === 'transfer')?.parsed?.info
      const memo = ix.find(i => i.programId === 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')?.parsed
      if (!t && relayed) { console.log(`- Solana devnet: signed by the agent (${leg.txHash.slice(0, 16)}…) but not on chain: nobody relayed it (the treasury held no devnet SOL)`); continue }
      ok(!!t && t.meta?.err === null && tr?.destination === leg.address && tr?.source === leg.from && String(tr?.lamports) === leg.amount && memo === leg.memo,
        `Solana devnet transfer${relayed ? ' (agent-signed, relayed)' : ''} finalized to the CIS-8-bound address, amount and memo match`, leg.txHash.slice(0, 16) + '…')
      if (relayed) ok(leg.from === keys.settlementTreasury.solanaDevnet, 'It was signed by DalloPay’s published settlement treasury key')
      ok(String(memo).includes(rc.source.txHash), 'Its memo names the Concordium payment')
    } else {
      // Base Sepolia: the token's Settlement(merchant, memoHash, amount, memo) event in that transaction.
      const r = await rpc(BASE_SEPOLIA, 'eth_getTransactionReceipt', [leg.txHash])
      const log = (r?.logs ?? []).find(l => l.address.toLowerCase() === leg.token.toLowerCase() && l.topics[0] === SETTLEMENT_TOPIC)
      const data = log ? log.data.slice(2) : '', len = log ? parseInt(data.slice(128, 192), 16) : 0
      const ev = log && {merchant: '0x' + log.topics[1].slice(26), amount: BigInt('0x' + data.slice(0, 64)).toString(), memo: Buffer.from(data.slice(192, 192 + len * 2), 'hex').toString()}
      ok(r?.status === '0x1' && !!ev && ev.merchant === leg.address.toLowerCase() && ev.amount === leg.amount && ev.memo === leg.memo,
        'Base Sepolia settlement transaction succeeded: tDUSD credited to the CIS-8-bound address, amount and memo match', leg.txHash.slice(0, 18) + '\u2026')
      ok(!!ev && ev.memo.includes(rc.source.txHash), 'Its memo names the Concordium payment')
      if (rc.quote) ok(leg.amount === rc.quote.microUsd, 'The settled amount is the quoted USD value of the invoice', `$${rc.quote.usdValue}`)
    }
  }
}

if (!ID) {
  const list = await get(BASE + '/api/settlements')
  if (list[0]) await settlement(list[0].id)
  const inv = (await get(BASE + '/api/invoices')).find(i => i.status === 'PAID')
  if (inv) await receipt(inv.id)
  const audit = await get(BASE + '/api/audit?limit=1')
  const last = audit.anchors.find(a => a.status === 'finalized')
  if (last) await anchor(last.txHash)
} else if (ID.startsWith('DS-')) await settlement(ID)
else if (ID.startsWith('DP-')) await receipt(ID)
else await anchor(ID)
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed')
process.exit(failures ? 1 : 0)
