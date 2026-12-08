// Offline test doubles. Signatures are real ed25519 signatures; only the network is replaced.
import { DatabaseSync } from 'node:sqlite'
import { ed25519 } from '@noble/curves/ed25519.js'
import { AccountAddress, Cbor, CcdAmount, SequenceNumber, TokenAmount, TokenId, TransactionHash, buildBasicAccountSigner } from '@concordium/web-sdk'
import { Transaction } from '@concordium/web-sdk/transactions'
import { createStore, sqliteAdapter } from '../src/store.js'
import { createApp } from '../src/app.js'
import { toHex } from '../src/util.js'

export const addr = byte => AccountAddress.toBase58(AccountAddress.fromBuffer(new Uint8Array(32).fill(byte)))
export function account(byte) {
  const secret = new Uint8Array(32).fill(byte + 100)
  return {address: addr(byte), signer: buildBasicAccountSigner(toHex(secret)), verifyKey: toHex(ed25519.getPublicKey(secret))}
}

export const MERCHANT = addr(1)
export const BADGE = 'JyP9YR7FtcBfA9LCHLQHU'

export function badgeRecord(over = {}) {
  return {badge: BADGE, tokenId: 1776, owner: MERCHANT, agentWallet: MERCHANT, status: 'Active', agentUri: 'https://example.org/card.json',
    metadataHash: 'ab'.repeat(32), card: {uri: 'https://example.org/card.json', sha256: 'ab'.repeat(32)},
    checks: {registry_contract: true, token_address_matches: true, network_testnet: true, status_active: true, card_hash_anchored: true, card_fetched: true, card_hash_matches: true},
    verified: true, ...over}
}

export function fakeRegistry(record = () => badgeRecord(), owners = {}) {
  return {
    agentsOwnedBy: async owner => owners[owner] ?? [],
    resolveBadge: async badge => record(badge),
    verifyCrossChainLink: async (r, kind, key) => ({chain: kind, key: {public_key_hex: key}, registered: true, owner: r.owner, linked: true}),
    indexer: async () => ({agents: [{token_id: 11, status: 'Revoked'}]}),
    badgeOf: id => 'badge-' + id
  }
}

/** A chain that checks every submitted transaction's signatures like a node would. */
export function fakeChain(accounts) {
  const nonces = new Map(), txs = new Map(), submitted = [], tokenEvents = new Map()
  const info = address => {
    const a = accounts.find(x => x.address === address)
    if (!a) throw Error('unknown account ' + address)
    return {accountAddress: AccountAddress.fromBase58(address), accountThreshold: 1, accountNonce: SequenceNumber.create(nonces.get(address) ?? 1n),
      accountAmount: CcdAmount.fromMicroCcd(a.balance ?? 1_000_000_000n),
      accountTokens: Object.entries(a.tokens ?? {}).map(([id, t]) => ({id: TokenId.fromString(id), state: {balance: TokenAmount.create(t.units, t.decimals)}})),
      accountCredentials: {0: {value: {contents: {credentialPublicKeys: {keys: {0: {schemeId: 'Ed25519', verifyKey: a.verifyKey}}, threshold: 1}}}}}}
  }
  const chain = {
    submitted,
    network: async () => ({network: 'testnet', genesis: 'test'}),
    nextNonce: async address => nonces.get(address) ?? 1n,
    accountInfo: async address => info(address),
    // Only what the PLT cross-check reads: the TokenTransfer event of a finalized token update.
    grpc: () => ({async getBlockItemStatus(h) {
      const ev = tokenEvents.get(TransactionHash.toHexString(h))
      return ev && {status: 'finalized', outcome: {summary: {events: [{tag: 'TokenTransfer', tokenId: {value: ev.tokenId}, to: {type: 'account', address: {address: ev.to}}, amount: {value: ev.amount}}]}}}
    }}),
    async submit(finalized) {
      const hash = toHex(Transaction.getAccountTransactionHash(finalized))
      const sender = finalized.header.sender.toString()
      if ((nonces.get(sender) ?? 1n) !== finalized.header.nonce.value) throw Error('nonce mismatch')
      submitted.push(finalized)
      nonces.set(sender, (nonces.get(sender) ?? 1n) + 1n)
      const p = finalized.payload
      if (p.operations) {
        // A token update: decode the CBOR operations like the token module would and move the balance.
        const tokenId = p.tokenId.value
        for (const op of Cbor.decode(p.operations, 'TokenOperation[]')) {
          if (!op.transfer) throw Error('unsupported token operation')
          const to = op.transfer.recipient.address.toString(), amount = op.transfer.amount.value
          const from = accounts.find(x => x.address === sender)
          if (!from?.tokens?.[tokenId] || from.tokens[tokenId].units < amount) throw Error('insufficient token balance')
          from.tokens[tokenId].units -= amount
          tokenEvents.set(hash, {tokenId, to, amount})
        }
      }
      txs.set(hash, {status: 'finalized', outcome: 'success', sender, to: p.toAddress?.toString(), amount: p.amount?.microCcdAmount?.toString(),
        cost: '5000', blockHashes: ['cd'.repeat(32)], registeredData: p.data ? toHex(p.data.data ?? p.data) : undefined})
      return hash
    },
    async status(hash) { return txs.get(hash) ?? {status: 'absent'} },
    async waitFinal(hash) {
      const s = txs.get(hash)
      return {hash, status: s.status, outcome: s.outcome, sender: s.sender, recipient: s.to, amount: s.amount, cost: s.cost, block: s.blockHashes[0], registeredData: s.registeredData ?? null}
    },
    tamper(hash, changes) { Object.assign(txs.get(hash), changes) }
  }
  return chain
}

export function testApp({record, accounts, payerTokens, plt = fakePlt(), adminToken = null, owners, extra = {}} = {}) {
  const sponsor = account(3), payer = {...account(2), tokens: payerTokens}
  const chain = fakeChain(accounts ?? [sponsor, payer, account(1)])
  const db = new DatabaseSync(':memory:')
  const store = createStore(sqliteAdapter(db))
  const pending = []
  const app = createApp({store, chain, sponsor, payer, publicUrl: 'https://agent.test', reg: fakeRegistry(record, owners), plt, adminToken, background: p => pending.push(p), ...extra})
  const call = (path, init = {}) => app.fetch(new Request('https://agent.test' + path, {...init, headers: {'content-type': 'application/json', ...(init.headers ?? {})}}))
  return {app, chain, store, sponsor, payer, call, settle: () => Promise.all(pending), close: () => db.close()}
}

/** Token metadata as the wallet-proxy would report it for a testnet PLT. */
export function fakePlt(tokens = {TUSD: {decimals: 6, paused: false}}) {
  return {
    info: async id => { const t = tokens[id]; if (!t) throw Error('unknown token ' + id); return {tokenId: id, ...t} },
    list: async () => Object.entries(tokens).map(([tokenId, t]) => ({tokenId, ...t}))
  }
}
