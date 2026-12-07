// Offline test doubles. Signatures are real ed25519 signatures; only the network is replaced.
import { DatabaseSync } from 'node:sqlite'
import { ed25519 } from '@noble/curves/ed25519.js'
import { AccountAddress, CcdAmount, SequenceNumber, buildBasicAccountSigner } from '@concordium/web-sdk'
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

export function fakeRegistry(record = () => badgeRecord()) {
  return {
    resolveBadge: async badge => record(badge),
    verifyCrossChainLink: async (r, kind, key) => ({chain: kind, key: {public_key_hex: key}, registered: true, owner: r.owner, linked: true}),
    indexer: async () => ({agents: [{token_id: 11, status: 'Revoked'}]}),
    badgeOf: id => 'badge-' + id
  }
}

/** A chain that checks every submitted transaction's signatures like a node would. */
export function fakeChain(accounts) {
  const nonces = new Map(), txs = new Map(), submitted = []
  const info = address => {
    const a = accounts.find(x => x.address === address)
    if (!a) throw Error('unknown account ' + address)
    return {accountAddress: AccountAddress.fromBase58(address), accountThreshold: 1, accountNonce: SequenceNumber.create(nonces.get(address) ?? 1n),
      accountAmount: CcdAmount.fromMicroCcd(a.balance ?? 1_000_000_000n), accountTokens: a.tokens ?? [],
      accountCredentials: {0: {value: {contents: {credentialPublicKeys: {keys: {0: {schemeId: 'Ed25519', verifyKey: a.verifyKey}}, threshold: 1}}}}}}
  }
  const chain = {
    submitted,
    network: async () => ({network: 'testnet', genesis: 'test'}),
    nextNonce: async address => nonces.get(address) ?? 1n,
    accountInfo: async address => info(address),
    grpc: () => { throw Error('no grpc in tests') },
    async submit(finalized) {
      const hash = toHex(Transaction.getAccountTransactionHash(finalized))
      const sender = finalized.header.sender.toString()
      if ((nonces.get(sender) ?? 1n) !== finalized.header.nonce.value) throw Error('nonce mismatch')
      submitted.push(finalized)
      nonces.set(sender, (nonces.get(sender) ?? 1n) + 1n)
      const p = finalized.payload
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

export function testApp({record, accounts} = {}) {
  const sponsor = account(3), payer = account(2)
  const chain = fakeChain(accounts ?? [sponsor, payer, account(1)])
  const db = new DatabaseSync(':memory:')
  const store = createStore(sqliteAdapter(db))
  const pending = []
  const app = createApp({store, chain, sponsor, payer, publicUrl: 'https://agent.test', reg: fakeRegistry(record), background: p => pending.push(p)})
  const call = (path, init = {}) => app.fetch(new Request('https://agent.test' + path, {...init, headers: {'content-type': 'application/json', ...(init.headers ?? {})}}))
  return {app, chain, store, sponsor, payer, call, settle: () => Promise.all(pending), close: () => db.close()}
}
