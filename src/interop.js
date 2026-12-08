// Ecosystem interop: DalloPay's buyer agent runs its Pre-flight Guard against another team's
// live x402 seller before it would sign anything. The guard reads only public data: the seller's 402
// answer, its agent card, the CIS-8004 registry and the agent card hash. It never pays from here.
// Fail-closed: any check it cannot complete is a refusal.
import { TESTNET, BUYER_2 } from './config.js'
import { checkMandate, DEFAULT_MANDATE } from './mandate.js'
import { badgeOf } from './registry.js'
import { headers as x402h } from './x402.js'
import { HttpError, sha256Hex } from './util.js'

const check = (id, label, pass, detail) => ({id, label, pass: !!pass, detail: detail == null ? null : String(detail)})
const REGISTRY_ID = `${TESTNET.caip2}:${TESTNET.cis8004.text.replace(',', '.')}`

export function sellerUrl(input) {
  let url
  try { url = new URL(String(input ?? '').trim()) } catch { throw new HttpError(400, 'invalid_url', 'Expected an https URL of an x402 resource') }
  if (url.protocol !== 'https:') throw new HttpError(400, 'invalid_url', 'Only https sellers are checked')
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(url.hostname) || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) throw new HttpError(400, 'invalid_url', 'Use a public host name')
  return url
}

async function fetchBounded(url, init = {}, fetchImpl = fetch) {
  const r = await fetchImpl(url, {redirect: 'manual', ...init, signal: AbortSignal.timeout(25000)})
  const bytes = new Uint8Array(await r.arrayBuffer()).slice(0, 256 * 1024)
  return {status: r.status, headers: r.headers, bytes, text: new TextDecoder().decode(bytes.slice(0, 64 * 1024))}
}

/**
 * @returns {verdict: 'PASS'|'BLOCK', code, checks, requirements, agent, url}
 * PASS means the buyer would sign this purchase under its mandate; BLOCK names the first failed check.
 */
export async function guardSeller(input, {method = 'GET', body, sender, mandate = DEFAULT_MANDATE, resolve, fetchImpl = fetch} = {}) {
  const url = sellerUrl(input)
  const checks = []
  let requirements = null, agent = null, record = null
  const init = method === 'POST' ? {method, body: body ?? '{}', headers: {'content-type': 'application/json'}} : {method: 'GET'}
  let first
  try { first = await fetchBounded(url, init, fetchImpl) } catch (e) { first = {status: 0, error: e.message, headers: new Headers()} }
  const header = first.headers.get('payment-required')
  let required = null
  try { required = header ? x402h.decodePaymentRequiredHeader(header) : null } catch { required = null }
  checks.push(check('http_402_x402_v2', 'Seller answers HTTP 402 with an x402 v2 PAYMENT-REQUIRED header (base64 JSON with accepts)',
    first.status === 402 && required?.x402Version === 2 && Array.isArray(required.accepts),
    first.status === 402 ? (header ? (required ? `x402Version ${required.x402Version}` : 'header is not base64 x402 v2 JSON') : 'no PAYMENT-REQUIRED header') : `HTTP ${first.status}${first.error ? ' ' + first.error : ''}`))
  requirements = required?.accepts?.find(r => r.scheme === 'exact' && r.network === TESTNET.caip2) ?? null
  checks.push(check('concordium_testnet_offer', 'An exact-scheme offer on Concordium testnet (CAIP-2 pinned)', !!requirements, requirements ? requirements.network : (required?.accepts?.map(a => a.network).join(', ') || 'none')))

  // Who is the seller? Its own agent card names the CIS-8004 agent it claims to be.
  let card = null, cardSha = null
  try {
    const c = await fetchBounded(new URL('/.well-known/agent-card.json', url.origin), {}, fetchImpl)
    card = c.status === 200 ? JSON.parse(c.text) : {status: c.status}
    if (c.status === 200) cardSha = await sha256Hex(c.bytes)
  } catch (e) { card = {error: e.message} }
  const registration = Array.isArray(card?.registrations) ? card.registrations.find(r => String(r.agentRegistry ?? '') === REGISTRY_ID && Number.isInteger(Number(r.agentId))) : null
  checks.push(check('card_names_agent', 'The seller’s agent card names a CIS-8004 agent on the official testnet registry <12802,0>', !!registration,
    registration ? `agent #${registration.agentId}` : (card?.status ? `agent card HTTP ${card.status}` : card?.error ? 'agent card unreadable' : 'no testnet registration in the card')))
  if (registration) {
    try { record = await resolve(badgeOf(Number(registration.agentId))) } catch (e) { record = {verified: false, error: e.message} }
    agent = {agentId: Number(registration.agentId), badge: record?.badge ?? badgeOf(Number(registration.agentId)), status: record?.status ?? null, owner: record?.owner ?? null, agentWallet: record?.agentWallet ?? null, agentUri: record?.agentUri ?? null}
  }
  checks.push(check('badge_verified', 'That agent’s badge is Active and its anchored card hash matches the card served now', !!record?.verified,
    record ? `${record.status ?? 'unknown'}; card hash ${record.checks?.card_hash_matches ? 'matches' : 'does not match'}` : 'no agent to check'))
  let anchoredOrigin = null
  try { anchoredOrigin = record?.agentUri ? new URL(record.agentUri).origin : null } catch {}
  const sameBytes = !!cardSha && cardSha === String(record?.metadataHash ?? '').toLowerCase()
  checks.push(check('card_binds_origin', 'The seller’s origin serves that agent’s anchored card: byte-identical (SHA-256 = on-chain hash) or the anchored URI is on this origin', sameBytes || (!!anchoredOrigin && anchoredOrigin === url.origin),
    sameBytes ? `card bytes ${cardSha.slice(0, 16)}… = on-chain hash` : `anchored at ${anchoredOrigin ?? '—'}; origin card ${cardSha ? cardSha.slice(0, 16) + '…' : 'unavailable'}`))
  const wallet = record?.agentWallet ?? null
  const payTo = requirements?.payTo ?? null
  checks.push(check('payto_is_agent_wallet', 'payTo is the agent’s on-chain wallet (or its owner when no wallet is registered)', !!payTo && (wallet ? payTo === wallet : payTo === record?.owner),
    `payTo ${payTo ?? '—'}; agentWallet ${wallet ?? '—'}${wallet ? '' : '; owner ' + (record?.owner ?? '—')}`))
  const m = requirements ? checkMandate(requirements, {sender, mandate}) : {checks: []}
  for (const c of m.checks.filter(c => c.id !== 'seller_badge')) checks.push(check('mandate_' + c.id, 'Spend mandate: ' + c.id.replace(/_/g, ' '), c.pass, c.detail))
  const failed = checks.find(c => !c.pass)
  const identityFailed = checks.find(c => !c.pass && !c.id.startsWith('mandate_'))
  return {url: url.href, method, verdict: failed ? 'BLOCK' : 'PASS', identity: identityFailed ? 'REFUSED' : 'VERIFIED',
    budget: checks.some(c => c.id.startsWith('mandate_') && !c.pass) ? 'OVER_MANDATE' : 'WITHIN_MANDATE', code: failed ? 'guard_' + failed.id : null, reason: failed?.label ?? null,
    checkedAt: new Date().toISOString(), buyer: {agentId: BUYER_2.agentId, account: sender}, agent,
    requirements: requirements && {scheme: requirements.scheme, network: requirements.network, asset: requirements.asset, amount: requirements.amount, payTo: requirements.payTo, feePayer: requirements.extra?.feePayer ?? null, maxTimeoutSeconds: requirements.maxTimeoutSeconds},
    checks}
}
