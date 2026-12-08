#!/usr/bin/env node
// x402-guard: check an x402 seller before an agent pays it. One file, no dependencies.
//
// It reads only public data: the seller's HTTP 402 answer, the agent card at the seller's origin and
// Concordium's Agent Registry (CIS-8004). It never signs and never pays.
//
//   node x402-guard.mjs check <url> [--method POST] [--body '{"q":1}'] [--max-amount 1000000] [--json]
//   node x402-guard.mjs card <agentId> [--network testnet|mainnet] [--url <card url>] [--json]
//   curl -s https://raw.githubusercontent.com/Xx1132/dallopay-concordium-agent/main/packages/guard/x402-guard.mjs | node --input-type=module - check <url>
//
//   import { checkEndpoint, checkCard } from './x402-guard.mjs'
//   const r = await checkEndpoint('https://seller.example/paid')   // r.verdict: 'PASS' | 'FAIL'
//
// Works in Node 20+, Cloudflare Workers and browsers (fetch + WebCrypto). Exit code: 0 PASS, 1 FAIL, 2 usage or network error.
//
// What PASS means: the endpoint answers HTTP 402 with an x402 v2 PAYMENT-REQUIRED header; the agent card
// served at its origin names an agent in an official Concordium CIS-8004 registry; that agent is Active;
// the SHA-256 of the card bytes served now equals the metadata hash stored on chain (one changed byte
// fails); and at least one payment option pays an address the registry vouches for, while no option
// contradicts the registry. Chain facts come from Concordium's hosted Agent Registry over HTTPS.

export const VERSION = '0.2.0'
export const REGISTRY_MCP = 'https://agent-registry-mcp.concordium.com/mcp'
// The official registries. Mainnet addresses are the ones Concordium's hosted registry serves for mainnet
// agents; this tool only reads them.
export const NETWORKS = Object.freeze({
  testnet: Object.freeze({name: 'testnet', caip2: 'ccd:4221332d34e1694168c2a0c0b3fd0f27', cis8004: '12802.0', cis8: '12801.0', explorer: 'https://ccdexplorer.io/testnet'}),
  mainnet: Object.freeze({name: 'mainnet', caip2: 'ccd:9dd9ca4d19e9393877d2c44b70f89acb', cis8004: '10082.0', cis8: '10081.0', explorer: 'https://ccdexplorer.io/mainnet'})
})
const registryId = n => `${n.caip2}:${n.cis8004}`
const networkOfRegistry = id => Object.values(NETWORKS).find(n => registryId(n) === String(id ?? '').replace(/:(\d+),(\d+)$/, ':$1.$2')) ?? null

// ---- small primitives (WebCrypto, no dependencies) ------------------------------------------------
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
const unhex = h => Uint8Array.from(String(h).match(/../g) ?? [], x => parseInt(x, 16))
export const sha256Hex = async bytes => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))

/** Keccak-256 (the Ethereum hash, not SHA3-256). */
export function keccak256(input) {
  const RC = [0x1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an,
    0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n]
  const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14]
  const M = (1n << 64n) - 1n, rol = (x, n) => n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M : x
  const rate = 136, padded = new Uint8Array(Math.ceil((input.length + 1) / rate) * rate)
  padded.set(input); padded[input.length] ^= 0x01; padded[padded.length - 1] ^= 0x80
  const s = new Array(25).fill(0n)
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) { let v = 0n; for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(padded[off + i * 8 + b]); s[i] ^= v }
    for (let r = 0; r < 24; r++) {
      const c = [0, 1, 2, 3, 4].map(x => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20])
      for (let x = 0; x < 5; x++) { const d = c[(x + 4) % 5] ^ rol(c[(x + 1) % 5], 1); for (let y = 0; y < 25; y += 5) s[x + y] ^= d }
      const b = new Array(25)
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rol(s[x + 5 * y], ROT[x + 5 * y])
      for (let x = 0; x < 5; x++) for (let y = 0; y < 25; y += 5) s[x + y] = b[x + y] ^ (~b[(x + 1) % 5 + y] & M & b[(x + 2) % 5 + y])
      s[0] ^= RC[r]
    }
  }
  const out = new Uint8Array(32)
  for (let i = 0; i < 4; i++) for (let b = 0; b < 8; b++) out[i * 8 + b] = Number((s[i] >> BigInt(8 * b)) & 0xffn)
  return out
}
/** EVM address of an uncompressed secp256k1 public key (04 || X || Y, hex). */
export function evmAddress(publicKeyHex) {
  const key = unhex(String(publicKeyHex).replace(/^0x/, ''))
  if (key.length !== 65 || key[0] !== 4) throw Error('expected an uncompressed secp256k1 public key')
  return '0x' + hex(keccak256(key.slice(1)).slice(12))
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function base58decode(str) {
  let n = 0n
  for (const c of str) { const i = B58.indexOf(c); if (i < 0) throw Error('not base58'); n = n * 58n + BigInt(i) }
  const bytes = []
  while (n > 0n) { bytes.unshift(Number(n & 0xffn)); n >>= 8n }
  for (const c of str) { if (c !== '1') break; bytes.unshift(0) }
  return Uint8Array.from(bytes)
}
/** A Concordium badge (CIS-2 token address, Base58Check): version 2, contract index and subindex (LEB128), token id. */
export async function decodeBadge(badge) {
  const raw = base58decode(String(badge))
  if (raw.length < 8) throw Error('badge too short')
  const body = raw.slice(0, -4), sum = raw.slice(-4)
  const twice = new Uint8Array(await crypto.subtle.digest('SHA-256', await crypto.subtle.digest('SHA-256', body)))
  if (hex(twice.slice(0, 4)) !== hex(sum)) throw Error('badge checksum does not match')
  if (body[0] !== 2) throw Error('not a CIS-2 token address')
  let i = 1
  const leb = () => { let v = 0n, shift = 0n; for (;;) { const b = body[i++]; v |= BigInt(b & 0x7f) << shift; if (!(b & 0x80)) return v; shift += 7n } }
  const index = leb(), subindex = leb()
  let id = 0n
  for (let k = body.length - 1; k >= i; k--) id = (id << 8n) | BigInt(body[k])   // CIS-8004 token ids are little-endian
  return {contract: `${index}.${subindex}`, agentId: Number(id)}
}

// ---- I/O ---------------------------------------------------------------------------------------------
async function fetchBounded(url, init = {}, {fetch: f = fetch, timeoutMs = 25000} = {}) {
  const r = await f(url, {redirect: 'manual', ...init, signal: AbortSignal.timeout(timeoutMs)})
  const bytes = new Uint8Array(await r.arrayBuffer()).slice(0, 512 * 1024)
  return {status: r.status, headers: r.headers, bytes}
}
let rpcId = 0
/** One agent from Concordium's hosted Agent Registry (CIS-8004 agent_of), normalized. */
export async function registryAgent(network, agentId, {fetch: f = fetch, registryUrl = REGISTRY_MCP, timeoutMs = 25000} = {}) {
  const r = await f(registryUrl, {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json, text/event-stream'}, signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: {name: 'agent_of', arguments: {network, token_id: Number(agentId)}}})})
  const raw = await r.text()
  const body = JSON.parse(raw.includes('\ndata:') || raw.startsWith('data:') ? raw.split(/^data:/m).pop() : raw)
  const text = body?.result?.content?.find(c => c.type === 'text')?.text
  if (body?.error || body?.result?.isError || text === undefined) throw Error('registry: ' + String(body?.error?.message ?? text ?? 'empty answer').slice(0, 160))
  const a = JSON.parse(text)
  const key = a.external_reference?.key
  return {network: a.network, agentId: Number(a.token_id_u64 ?? a.token_id), badge: a.token_address, owner: a.owner_account ?? null, agentWallet: a.agent_wallet ?? null, agentUri: a.agent_uri ?? null,
    metadataHash: String(a.metadata_hash_hex ?? '').toLowerCase() || null, status: a.status ?? null, registeredAt: a.registered_at ?? null, revokedAt: a.revoked_at ?? null,
    externalKey: key ? {namespace: key.namespace, keyType: key.key_type, publicKeyHex: key.public_key_hex, cis8: a.external_reference.contract_address ? `${a.external_reference.contract_address.index}.${a.external_reference.contract_address.subindex}` : null} : null}
}
export function decodePaymentRequired(header) {
  try { const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(header).trim()), c => c.charCodeAt(0)))); return j && typeof j === 'object' ? j : null } catch { return null }
}

const check = (id, label, pass, detail = null) => ({id, label, pass: !!pass, detail: detail == null ? null : String(detail)})
const first16 = h => (h ? String(h).slice(0, 16) + '…' : '—')

/**
 * Does the registry vouch for the payTo of one payment option?
 *  - Concordium option on the badge's own network: payTo must be the agent wallet (or the owner when none is set).
 *  - EVM option on the network the badge's CIS-8 key is registered for: payTo must be that key's address.
 *  - any other network: the badge binds nothing there ('unbound').
 */
export function vouch(option, agent) {
  const net = NETWORKS[agent.network]
  const payTo = String(option.payTo ?? '')
  if (option.network === net?.caip2) {
    const wallet = agent.agentWallet ?? agent.owner
    return {state: payTo && payTo === wallet ? 'vouched' : 'mismatch', by: agent.agentWallet ? 'CIS-8004 agent wallet' : 'CIS-8004 owner', expected: wallet}
  }
  if (agent.externalKey && option.network === agent.externalKey.namespace && /secp256k1/.test(agent.externalKey.keyType ?? '')) {
    let expected = null
    try { expected = evmAddress(agent.externalKey.publicKeyHex) } catch { /* stays null */ }
    return {state: expected && payTo.toLowerCase() === expected ? 'vouched' : 'mismatch', by: `CIS-8 key <${String(agent.externalKey.cis8 ?? '?').replace('.', ',')}> for ${agent.externalKey.namespace}`, expected}
  }
  return {state: 'unbound', by: null, expected: null}
}

/**
 * Check an x402 endpoint. Options: method, body, headers, maxAmount (smallest unit, applies to vouched
 * options), fetch, registryUrl, cardPath. Never throws for a seller-side problem: that is a failed check.
 */
export async function checkEndpoint(input, opts = {}) {
  const url = new URL(String(input))
  if (!/^https?:$/.test(url.protocol)) throw Error('expected an http(s) URL')
  const io = {fetch: opts.fetch ?? fetch, timeoutMs: opts.timeoutMs ?? 25000, registryUrl: opts.registryUrl ?? REGISTRY_MCP}
  const checks = [], warnings = []
  const method = opts.method === 'POST' ? 'POST' : 'GET'
  const init = method === 'POST' ? {method, body: opts.body ?? '{}', headers: {'content-type': 'application/json', ...(opts.headers ?? {})}} : {method, headers: opts.headers ?? {}}

  // 1. The 402 answer.
  let res
  try { res = await fetchBounded(url, init, io) } catch (e) { res = {status: 0, error: e.message, headers: new Headers(), bytes: new Uint8Array()} }
  checks.push(check('http_402', 'The endpoint answers HTTP 402 Payment Required', res.status === 402, res.status ? `HTTP ${res.status}` : `no answer: ${res.error}`))
  const header = res.headers.get('payment-required')
  const required = header ? decodePaymentRequired(header) : null
  const offers = required?.x402Version === 2 && Array.isArray(required.accepts) ? required.accepts.filter(a => a && typeof a === 'object') : []
  checks.push(check('x402_v2', 'x402 v2: a PAYMENT-REQUIRED header that is base64 JSON with payment options', offers.length > 0,
    header ? (required ? `x402Version ${required.x402Version ?? '?'}, ${offers.length} option(s)` : 'header is not base64 JSON') : 'no PAYMENT-REQUIRED header'))

  // 2. Who does the seller say it is? The card at its own origin.
  const cardUrl = new URL(opts.cardPath ?? '/.well-known/agent-card.json', url.origin)
  let card = null, cardSha = null, cardBytes = 0
  try {
    const c = await fetchBounded(cardUrl, {}, io)
    if (c.status === 200) { cardSha = await sha256Hex(c.bytes); cardBytes = c.bytes.length; card = JSON.parse(new TextDecoder().decode(c.bytes)) } else card = {httpStatus: c.status}
  } catch (e) { card = {error: e.message} }
  checks.push(check('agent_card', 'An agent card is served at the seller’s origin', !!cardSha && !card?.error, cardSha ? `${cardUrl.pathname}, ${cardBytes} bytes, sha256 ${first16(cardSha)}` : card?.httpStatus ? `HTTP ${card.httpStatus}` : card?.error ?? 'unreadable'))
  const named = (Array.isArray(card?.registrations) ? card.registrations : []).map(r => ({network: networkOfRegistry(r.agentRegistry), agentId: Number(r.agentId)})).filter(r => r.network && Number.isInteger(r.agentId))
  checks.push(check('card_names_agent', 'The card names an agent in an official Concordium CIS-8004 registry', named.length > 0,
    named.length ? named.map(r => `#${r.agentId} on ${r.network.name} <${r.network.cis8004.replace('.', ',')}>`).join(', ') : 'no Concordium registration in the card'))

  // 3. The registry's record of each named agent; the one whose anchored hash equals the served bytes is the seller.
  const candidates = []
  for (const r of named.slice(0, 4)) {
    try {
      const a = await registryAgent(r.network.name, r.agentId, io)
      let contractOk = false
      try { const d = await decodeBadge(a.badge); contractOk = d.contract === r.network.cis8004 && d.agentId === r.agentId } catch { /* stays false */ }
      candidates.push({...a, contractOk, bound: !!cardSha && a.metadataHash === cardSha})
    } catch (e) { candidates.push({network: r.network.name, agentId: r.agentId, error: e.message}) }
  }
  let agent = candidates.find(a => a.bound) ?? null
  // A card anchored at another path of the same origin: hash those bytes instead.
  if (!agent) {
    for (const a of candidates.filter(a => a.agentUri && !a.error)) {
      try {
        const anchored = new URL(a.agentUri)
        if (anchored.origin !== url.origin || anchored.href === cardUrl.href) continue
        const c = await fetchBounded(anchored, {}, io)
        if (c.status === 200 && await sha256Hex(c.bytes) === a.metadataHash) { a.bound = true; a.boundAt = anchored.href; agent = a; break }
      } catch { /* not bound */ }
    }
  }
  const shown = agent ?? candidates.find(a => !a.error) ?? null
  checks.push(check('badge_official', 'The badge token belongs to the official registry contract of its network', !!shown?.contractOk, shown ? `${shown.badge} on ${shown.network}` : candidates[0]?.error ?? 'no agent resolved'))
  checks.push(check('badge_active', 'The agent’s CIS-8004 badge is Active', shown?.status === 'Active', shown ? `#${shown.agentId} ${shown.status}${shown.revokedAt ? ' since ' + shown.revokedAt : ''}` : 'no agent resolved'))
  checks.push(check('card_hash_on_chain', 'SHA-256 of the card bytes served now equals the metadata hash stored on chain', !!agent,
    agent ? `${first16(agent.metadataHash)} (agent #${agent.agentId}, ${agent.network})` : shown ? `served ${first16(cardSha)}, on chain ${first16(shown.metadataHash)}${shown.agentUri ? ', anchored at ' + shown.agentUri : ''}` : 'nothing to compare'))

  // 4. Every payment option against what the registry vouches for.
  const options = offers.map(o => {
    const v = agent ? vouch(o, agent) : {state: 'unverified', by: null, expected: null}
    return {scheme: o.scheme ?? null, network: o.network ?? null, asset: o.asset ?? null, amount: o.amount ?? null, payTo: o.payTo ?? null, feePayer: o.extra?.feePayer ?? null, ...v}
  })
  const vouched = options.filter(o => o.state === 'vouched'), mismatched = options.filter(o => o.state === 'mismatch'), unbound = options.filter(o => o.state === 'unbound')
  checks.push(check('payto_vouched', 'At least one payment option pays an address the registry vouches for', vouched.length > 0,
    vouched.length ? vouched.map(o => `${o.network} → ${o.payTo} (${o.by})`).join('; ') : agent ? 'no option on a network this badge binds an address for' : 'seller identity not established'))
  checks.push(check('payto_no_mismatch', 'No payment option contradicts the registry', mismatched.length === 0,
    mismatched.length ? mismatched.map(o => `${o.network}: payTo ${o.payTo}, registry says ${o.expected}`).join('; ') : `${options.length} option(s) read`))
  if (unbound.length) warnings.push(`${unbound.length} option(s) on networks the badge binds no address for (${[...new Set(unbound.map(o => o.network))].join(', ')}): not vouched, pay only a vouched option`)
  for (const o of vouched) if (!/^\d+$/.test(String(o.amount))) warnings.push(`${o.network}: amount "${o.amount}" is not an integer in the smallest unit`)
  if (opts.maxAmount != null && vouched.length) {
    const within = vouched.filter(o => /^\d+$/.test(String(o.amount)) && BigInt(o.amount) <= BigInt(opts.maxAmount))
    checks.push(check('policy_max_amount', `Policy: a vouched option costs at most ${opts.maxAmount} (smallest unit)`, within.length > 0, vouched.map(o => `${o.network}: ${o.amount}`).join('; ')))
  }
  const failed = checks.find(c => !c.pass)
  return {tool: 'x402-guard', version: VERSION, url: url.href, method, checkedAt: new Date().toISOString(), verdict: failed ? 'FAIL' : 'PASS', code: failed ? failed.id : null, reason: failed ? failed.label : null,
    agent: shown && !shown.error ? {agentId: shown.agentId, network: shown.network, registry: NETWORKS[shown.network] ? `<${NETWORKS[shown.network].cis8004.replace('.', ',')}>` : null, badge: shown.badge, status: shown.status, owner: shown.owner,
      agentWallet: shown.agentWallet, agentUri: shown.agentUri, metadataHash: shown.metadataHash, externalKey: shown.externalKey, explorer: NETWORKS[shown.network] && shown.owner ? `${NETWORKS[shown.network].explorer}/account/${shown.owner}` : null} : null,
    card: {url: cardUrl.href, sha256: cardSha, bytes: cardBytes, matchesOnChain: !!agent}, options, payable: vouched, warnings, checks,
    source: {registry: io.registryUrl, note: 'chain facts are read from Concordium’s hosted Agent Registry over HTTPS; this tool never signs or pays'}}
}

/** The one-byte card check on its own: the bytes an agent card URL serves now against the on-chain metadata hash. */
export async function checkCard({agentId, network = 'testnet', url = null}, opts = {}) {
  if (!NETWORKS[network]) throw Error('network must be testnet or mainnet')
  if (!Number.isInteger(Number(agentId)) || Number(agentId) < 0) throw Error('agentId must be a number')
  const io = {fetch: opts.fetch ?? fetch, timeoutMs: opts.timeoutMs ?? 25000, registryUrl: opts.registryUrl ?? REGISTRY_MCP}
  const checks = []
  let agent = null, error = null
  try { agent = await registryAgent(network, Number(agentId), io) } catch (e) { error = e.message }
  checks.push(check('agent_registered', `Agent #${agentId} is in the official ${network} registry <${NETWORKS[network].cis8004.replace('.', ',')}>`, !!agent, agent ? agent.badge : error))
  let contractOk = false
  if (agent) { try { const d = await decodeBadge(agent.badge); contractOk = d.contract === NETWORKS[network].cis8004 && d.agentId === Number(agentId) } catch { /* stays false */ } }
  checks.push(check('badge_official', 'The badge token decodes to that registry contract and agent id', contractOk, agent?.badge ?? null))
  checks.push(check('badge_active', 'The badge is Active', agent?.status === 'Active', agent?.status ?? null))
  const cardUrl = url ?? agent?.agentUri ?? null
  let sha = null, bytes = 0, fetchError = null
  if (cardUrl) { try { const c = await fetchBounded(cardUrl, {}, io); if (c.status === 200) { sha = await sha256Hex(c.bytes); bytes = c.bytes.length } else fetchError = `HTTP ${c.status}` } catch (e) { fetchError = e.message } }
  checks.push(check('card_served', 'The agent card is served', !!sha, sha ? `${cardUrl}, ${bytes} bytes` : fetchError ?? 'the agent has no agent_uri'))
  checks.push(check('card_hash_on_chain', 'SHA-256 of the served bytes equals the on-chain metadata hash, byte for byte', !!sha && sha === agent?.metadataHash, `served ${sha ?? '—'} · on chain ${agent?.metadataHash ?? '—'}`))
  if (url && agent?.agentUri) checks.push(check('card_url_anchored', 'The checked URL is the agent_uri stored on chain', url === agent.agentUri, `on chain ${agent.agentUri}`))
  const failed = checks.find(c => !c.pass)
  return {tool: 'x402-guard', version: VERSION, command: 'card', checkedAt: new Date().toISOString(), verdict: failed ? 'FAIL' : 'PASS', code: failed ? failed.id : null, reason: failed ? failed.label : null,
    agent, card: {url: cardUrl, sha256: sha, bytes}, checks, source: {registry: io.registryUrl}}
}

export function formatReport(r) {
  const lines = [`x402-guard ${r.version} · ${r.command === 'card' ? 'agent card check' : r.url}`, '']
  for (const c of r.checks) lines.push(`${c.pass ? '✓' : '✗'} ${c.label}${c.detail ? '  (' + c.detail + ')' : ''}`)
  if (r.options?.length) {
    lines.push('', 'Payment options:')
    for (const o of r.options) lines.push(`  ${o.state === 'vouched' ? '✓' : o.state === 'mismatch' ? '✗' : '·'} ${o.network}  ${o.amount} ${String(o.asset ?? 'native').slice(0, 20)}  → ${o.payTo}  [${o.state}${o.by ? ': ' + o.by : ''}]`)
  }
  for (const w of r.warnings ?? []) lines.push('', '! ' + w)
  lines.push('', r.verdict === 'PASS' ? 'PASS' : `FAIL: ${r.reason}`)
  return lines.join('\n')
}

const USAGE = `x402-guard ${VERSION}: check an x402 seller before an agent pays it (read-only, no dependencies)

  x402-guard check <url> [--method POST] [--body <json>] [--max-amount <units>] [--json] [--output <file.json>]
  x402-guard card <agentId> [--network testnet|mainnet] [--url <card url>] [--json] [--output <file.json>]

Exit code: 0 PASS, 1 FAIL, 2 usage or network error.`

export async function main(argv, {log = console.log, error = console.error} = {}) {
  const args = [...argv], flags = {}
  const positional = []
  while (args.length) {
    const a = args.shift()
    if (a === '--json') flags.json = true
    else if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); flags[k] = v ?? args.shift() }
    else positional.push(a)
  }
  const [command, target] = positional
  try {
    let result
    if (command === 'check' && target) result = await checkEndpoint(target, {method: flags.method, body: flags.body, maxAmount: flags['max-amount'], registryUrl: flags.registry})
    else if (command === 'card' && target) result = await checkCard({agentId: Number(target), network: flags.network ?? 'testnet', url: flags.url ?? null}, {registryUrl: flags.registry})
    else { log(USAGE); return command === 'help' || flags.help !== undefined ? 0 : 2 }
    if (flags.output) { const {writeFileSync} = await import('node:fs'); writeFileSync(flags.output, JSON.stringify(result, null, 2) + String.fromCharCode(10)) }
    log(flags.json ? JSON.stringify(result, null, 2) : formatReport(result))
    return result.verdict === 'PASS' ? 0 : 1
  } catch (e) { error('x402-guard: ' + e.message); return 2 }
}

// Run as a program only in Node: `node x402-guard.mjs …`, or piped into `node --input-type=module - …`.
// Imported as a module (Node, Workers, browsers) nothing below runs. packages/guard/cli.mjs is the bin entry.
if (typeof process !== 'undefined' && process.release?.name === 'node' && globalThis.navigator?.userAgent !== 'Cloudflare-Workers' && Array.isArray(process.argv)) {
  const invoked = process.argv[1]
  let direct = invoked === '-'
  if (!direct && invoked) {
    try {
      const [{realpathSync}, {fileURLToPath}] = await Promise.all([import('node:fs'), import('node:url')])
      direct = realpathSync(invoked) === realpathSync(fileURLToPath(import.meta.url))
    } catch { /* imported from elsewhere */ }
  }
  if (direct) process.exit(await main(process.argv.slice(2)))
}
