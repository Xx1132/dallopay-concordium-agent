// Concordium testnet access. Two independent paths:
//  - a ConcordiumGRPCClient (gRPC-web in Workers/browsers, gRPC in Node) for account info and finality
//  - the official wallet-proxy over HTTPS for nonces, raw submission and independent status checks
// The wallet-proxy path is also used to double-check every receipt the node path produced.
import { AccountAddress, BlockHash, ConcordiumGRPCWebClient, TransactionHash, TokenId, TransactionSummaryType } from '@concordium/web-sdk'
import { Transaction } from '@concordium/web-sdk/transactions'
import { TESTNET } from './config.js'
import { fetchJson, toHex } from './util.js'

const sleep = ms => new Promise(r => setTimeout(r, ms))

export function createChain({grpcClient, walletProxy = TESTNET.walletProxy, preferWalletProxy = false} = {}) {
  let client = grpcClient
  const grpc = () => (client ??= new ConcordiumGRPCWebClient(TESTNET.grpcWeb.url, TESTNET.grpcWeb.port, {timeout: 15000}))
  const wp = (path, init) => fetchJson(walletProxy + path, init, 20000)
  const locks = new Map(), issued = new Map()

  const chain = {
    /** Latest finalized transactions of an account, newest first (wallet-proxy), used to find a memo payment. */
    accountTransactions: (address, limit = 100) => wp(`/v1/accTransactions/${address}?order=descending&limit=${limit}`),
    grpc,
    async network() {
      const status = await grpc().getConsensusStatus()
      const genesis = BlockHash.toHexString(status.genesisBlock)
      if (genesis !== TESTNET.genesis) throw Error('Unexpected Concordium genesis block ' + genesis)
      return {network: TESTNET.name, genesis, lastFinalizedBlock: BlockHash.toHexString(status.lastFinalizedBlock), lastFinalizedHeight: status.lastFinalizedBlockHeight?.toString()}
    },
    async nextNonce(address) {
      if (!preferWalletProxy) {
        try {
          const {nonce} = await grpc().getNextAccountNonce(AccountAddress.fromBase58(address))
          return BigInt(nonce?.value ?? nonce)
        } catch { /* fall through to wallet-proxy */ }
      }
      const r = await wp('/v0/accNonce/' + address)
      return BigInt(r.nonce)
    },
    /**
     * Nonce for a new transaction from an account this service signs for. Serialized per account,
     * and never below the last nonce this process handed out in the past two minutes, so two
     * concurrent signatures cannot collide while the first transaction is still unfinalized.
     */
    reserveNonce(address) {
      const run = (locks.get(address) ?? Promise.resolve()).then(async () => {
        const remote = await chain.nextNonce(address)
        const local = issued.get(address)
        const next = local && Date.now() - local.at < 120000 && local.nonce >= remote ? local.nonce + 1n : remote
        issued.set(address, {nonce: next, at: Date.now()})
        return next
      })
      locks.set(address, run.catch(() => {}))
      return run
    },
    releaseNonce(address) { issued.delete(address) },
    accountInfo: address => grpc().getAccountInfo(AccountAddress.fromBase58(address)),
    async balances(address) {
      const r = await wp('/v2/accBalance/' + address)
      const b = r.finalizedBalance ?? r.currentBalance
      return {microCcd: b?.accountAtDisposal ?? b?.accountAmount, nonce: b?.accountNonce, tokens: b?.accountTokens ?? []}
    },
    tokenInfo: tokenId => grpc().getTokenInfo(TokenId.fromString(tokenId)),
    /** Submit a fully signed transaction. Returns the transaction hash (hex). */
    async submit(finalized) {
      const hash = toHex(Transaction.getAccountTransactionHash(finalized))
      if (!preferWalletProxy) {
        try { return TransactionHash.toHexString(await grpc().sendTransaction(finalized)) }
        catch (error) { if (!/fetch|network|unavailable|INTERNAL|connect/i.test(error.message)) throw error }
      }
      const bytes = Transaction.serializeBlockItem(finalized)
      const r = await wp('/v0/submitRawTransaction', {method: 'PUT', headers: {'content-type': 'application/octet-stream'}, body: bytes})
      if (r?.submissionId && r.submissionId !== hash) throw Error('wallet-proxy returned an unexpected submission id')
      return hash
    },
    /** Independent status via the wallet-proxy. */
    async status(hash) {
      return wp('/v0/submissionStatus/' + hash)
    },
    /** Wait for ConcordiumBFT finalization and return a normalized summary. */
    async waitFinal(hash, timeoutMs = 90000) {
      const deadline = Date.now() + timeoutMs
      let last
      while (Date.now() < deadline) {
        try {
          last = await chain.status(hash)
          if (last.status === 'finalized') return normalizeStatus(hash, last)
        } catch (error) { last = {error: error.message} }
        await sleep(2000)
      }
      throw Error(`Transaction ${hash} not finalized within ${timeoutMs / 1000}s (last: ${JSON.stringify(last).slice(0, 200)})`)
    }
  }
  return chain
}

export function normalizeStatus(hash, s) {
  return {
    hash, status: s.status, outcome: s.outcome ?? null, block: s.blockHashes?.[0] ?? null,
    sender: s.sender ?? null, recipient: s.to ?? null, amount: s.amount ?? null, cost: s.cost ?? null, sponsor: s.sponsor ?? null,
    memo: s.memo ?? null, registeredData: s.registeredData ?? null, rejectReason: s.rejectReason ?? null,
    explorer: `${TESTNET.explorer}/transaction/${hash}`
  }
}

/** Summary from a gRPC BlockItemSummary, for code paths that use the node directly. */
export function summarizeBlockItem(hash, item) {
  const summary = item?.outcome?.summary ?? item?.summary
  if (!summary || summary.type !== TransactionSummaryType.AccountTransaction) return {hash}
  return {hash, type: summary.transactionType, sender: summary.sender?.address ?? null}
}
