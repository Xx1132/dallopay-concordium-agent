// Live integration with Concordium's official Agent Registry services:
//  - hosted MCP server (JSON-RPC over HTTP) for CIS-8004 badges and CIS-8 external keys
//  - registry indexer for history and CIS-8 key listings
// Nothing here is cached across requests except where noted; every verdict reflects the chain.
import { AccountAddress, ContractAddress, tokenAddressFromBase58, tokenAddressToBase58 } from '@concordium/web-sdk'
import { TESTNET } from './config.js'
import { fetchJson, sha256Hex, HttpError } from './util.js'

let rpcId = 0
export async function callRegistryTool(name, args, {url = TESTNET.registryMcp, timeoutMs = 25000} = {}) {
  const body = await fetchJson(url, {
    method: 'POST',
    headers: {'content-type': 'application/json', accept: 'application/json, text/event-stream'},
    body: JSON.stringify({jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: {name, arguments: {network: TESTNET.name, ...args}}})
  }, timeoutMs)
  if (body?.error) throw Error(`Registry MCP ${name}: ${body.error.message}`)
  const result = body?.result
  const text = result?.content?.find(c => c.type === 'text')?.text
  if (result?.isError) throw Error(`Registry MCP ${name}: ${text}`)
  if (text === undefined) throw Error(`Registry MCP ${name}: empty result`)
  try { return JSON.parse(text) } catch { return text }
}

export const indexer = (path, base = TESTNET.indexer) => fetchJson(base + path + (path.includes('?') ? '&' : '?') + 'network=' + TESTNET.name)

export function parseBadge(badge) {
  if (typeof badge !== 'string' || badge.length < 10 || badge.length > 60) throw new HttpError(400, 'invalid_badge', 'Invalid badge token address')
  let parsed
  try { parsed = tokenAddressFromBase58(badge) } catch { throw new HttpError(400, 'invalid_badge', 'Badge is not a Base58Check CIS-2 token address') }
  const {contract, id} = parsed
  if (contract.index !== TESTNET.cis8004.index || contract.subindex !== TESTNET.cis8004.subindex) {
    throw new HttpError(403, 'foreign_registry', `Badge is not issued by the official testnet CIS-8004 registry <${TESTNET.cis8004.text}>`)
  }
  // CIS-8004 token ids are u64 little-endian.
  const bytes = typeof id === 'string' ? Uint8Array.from(id.match(/../g) ?? [], h => parseInt(h, 16)) : id
  let tokenId = 0n
  for (let i = bytes.length - 1; i >= 0; i--) tokenId = (tokenId << 8n) | BigInt(bytes[i])
  return {badge, tokenId: Number(tokenId)}
}

/** Canonical CIS-2 token address of a CIS-8004 agent id (u64 little-endian token id). */
export function badgeOf(tokenId) {
  let n = BigInt(tokenId), hex = ''
  for (let i = 0; i < 8; i++) { hex += (n & 0xffn).toString(16).padStart(2, '0'); n >>= 8n }
  return tokenAddressToBase58({contract: ContractAddress.create(TESTNET.cis8004.index, TESTNET.cis8004.subindex), id: hex})
}

const normalizeAccount = a => AccountAddress.toBase58(AccountAddress.fromBase58(a))

/**
 * Resolve a badge to a fully checked identity record. The hosted MCP gives the on-chain record;
 * the agent card is fetched here and hashed independently, so the verdict does not rely on the
 * registry service's own hash claim.
 */
export async function resolveBadge(badge, {tool = callRegistryTool, fetchCard = fetchCardBytes} = {}) {
  const {tokenId} = parseBadge(badge)
  const record = await tool('agent_of', {token_id: tokenId})
  if (!record || typeof record !== 'object') throw new HttpError(404, 'badge_not_found', 'No agent is registered under this badge')
  const checks = {
    registry_contract: true,
    token_address_matches: record.token_address === badge,
    network_testnet: record.network === TESTNET.name,
    status_active: record.status === 'Active',
    card_hash_anchored: /^[0-9a-f]{64}$/i.test(record.metadata_hash_hex ?? '')
  }
  let card = null
  if (record.agent_uri) {
    try {
      const fetched = await fetchCard(record.agent_uri)
      card = {uri: record.agent_uri, sha256: await sha256Hex(fetched), bytes: fetched.length}
    } catch (error) { card = {uri: record.agent_uri, error: error.message} }
  }
  checks.card_fetched = !!card?.sha256
  checks.card_hash_matches = !!card?.sha256 && card.sha256 === record.metadata_hash_hex?.toLowerCase()
  const owner = record.owner_account ? normalizeAccount(record.owner_account) : null
  const agentWallet = record.agent_wallet ? normalizeAccount(record.agent_wallet) : null
  return {
    badge, tokenId, owner, agentWallet, status: record.status, agentUri: record.agent_uri,
    metadataHash: record.metadata_hash_hex, card, checks,
    verified: Object.values(checks).every(Boolean),
    registeredAt: record.registered_at, revokedAt: record.revoked_at ?? null, revocationReason: record.revocation_reason ?? null, source: TESTNET.registryMcp
  }
}

/** Agents whose CIS-8004 owner is this account, from the registry indexer. */
export async function agentsOwnedBy(owner, {query = indexer} = {}) {
  const r = await query('/agents?owner=' + encodeURIComponent(owner) + '&limit=20')
  return (r?.agents ?? []).filter(a => a.owner_account === owner).map(a => ({tokenId: a.token_id, status: a.status, badge: badgeOf(a.token_id)}))
}

/**
 * The verified badge of an account, for agent-to-agent checks in either direction: the account must
 * own an Active CIS-8004 agent (or be its agent wallet) whose card still hashes to the anchored value.
 */
export async function accountBadge(account, {owned = agentsOwnedBy, resolve = resolveBadge} = {}) {
  try {
    const active = (await owned(account)).filter(a => a.status === 'Active')
    if (!active.length) return {verified: false, account, reason: 'no Active CIS-8004 badge owned by this account'}
    const rec = await resolve(active[0].badge)
    const holds = rec.owner === account || rec.agentWallet === account
    return {verified: !!rec.verified && holds, account, badge: rec.badge, tokenId: rec.tokenId, status: rec.status,
      cardHashMatches: !!rec.checks?.card_hash_matches, reason: rec.verified && holds ? null : 'badge checks failed'}
  } catch (error) { return {verified: false, account, reason: 'registry lookup failed: ' + error.message} }
}

export async function fetchCardBytes(uri) {
  const url = new URL(uri)
  if (url.protocol !== 'https:') throw Error('Agent card must be served over HTTPS')
  // Redirects are refused: the bytes must come from the anchored URI itself. ('manual' rather than
  // 'error', which Cloudflare Workers reject without a compatibility flag.)
  const response = await fetch(url, {redirect: 'manual', signal: AbortSignal.timeout(15000)})
  if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) throw Error('Agent card URI redirects; refusing')
  if (!response.ok) throw Error('Agent card HTTP ' + response.status)
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length > 256 * 1024) throw Error('Agent card too large')
  return bytes
}

// ---- CIS-8 External Key Registry <12801,0> -------------------------------------------------
export const EXTERNAL_KEY_TYPES = Object.freeze({
  base: {namespace: 'eip155:8453', key_type: 'secp256k1-uncompressed', proof_scheme: 'ethereum-personal-sign', label: 'Base (EVM)'},
  solana: {namespace: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', key_type: 'ed25519', proof_scheme: 'solana-ed25519', label: 'Solana'}
})

export function externalKey(kind, publicKeyHex) {
  const type = EXTERNAL_KEY_TYPES[kind]
  if (!type) throw new HttpError(400, 'invalid_chain', 'Supported external chains: ' + Object.keys(EXTERNAL_KEY_TYPES).join(', '))
  const hex = String(publicKeyHex ?? '').replace(/^0x/, '').toLowerCase()
  const expected = kind === 'base' ? 130 : 64
  if (!/^[0-9a-f]+$/.test(hex) || hex.length !== expected) throw new HttpError(400, 'invalid_public_key', `${type.label} public key must be ${expected / 2} bytes hex`)
  return {namespace: type.namespace, key_type: type.key_type, public_key_hex: hex}
}

/** CIS-8 owner_of_key: which Concordium account controls this external wallet key (or null). */
export async function ownerOfKey(kind, publicKeyHex, {tool = callRegistryTool} = {}) {
  const key = externalKey(kind, publicKeyHex)
  const registration = await tool('owner_of_key', {external_key: key})
  if (!registration || registration === 'null') return {key, registered: false, owner: null}
  const owner = registration.owner_account ?? registration.owner ?? registration.account
  return {key, registered: true, owner: owner ? normalizeAccount(owner) : null, status: registration.status ?? null, metadata: registration.metadata ?? null, raw: registration}
}

/**
 * Cross-chain link check: an external payout wallet is trusted only if CIS-8 says its key is
 * owned by the same Concordium account that owns the active CIS-8004 badge.
 */
export async function verifyCrossChainLink(badgeRecord, kind, publicKeyHex, opts) {
  const link = await ownerOfKey(kind, publicKeyHex, opts)
  const active = !link.status || link.status === 'Active'
  return {
    ...link, chain: EXTERNAL_KEY_TYPES[kind].label, badgeOwner: badgeRecord.owner,
    linked: link.registered && active && link.owner === badgeRecord.owner
  }
}

export async function listCis8Keys(owner) {
  const q = owner ? '?owner=' + encodeURIComponent(owner) : ''
  return indexer('/cis8/keys' + q)
}
