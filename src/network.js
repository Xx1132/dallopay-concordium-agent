import { AccountAddress, BlockHash, TransactionHash, TransactionKindString, TransactionStatusEnum, TransactionSummaryType, isKnown, tokenAddressFromBase58 } from '@concordium/web-sdk'
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs'

export const genesis = '4221332d34e1694168c2a0c0b3fd0f273809612cb13d000d5c2e00e85f50f796'
export const chain = 'ccd:' + genesis.slice(0, 32)
const resolver = 'https://agent-registry-mcp.concordium.com/v1/check-badge/'

export function verifiedOwner(badge, result) {
  const { contract } = tokenAddressFromBase58(badge)
  if (contract.index !== 12802n || contract.subindex !== 0n || result.network !== 'testnet' ||
      result.expected?.chain !== chain || result.expected?.contracts?.cis8004 !== '12802,0' ||
      result.token_address !== badge) throw Error('Badge does not belong to the official testnet registry')
  const checks = result.checks ?? {}
  if (result.badge_valid !== true || checks.chain_matches === false || result.on_chain?.status !== 'Active' ||
      !['on_chain_agent_found', 'status_active', 'card_fetched', 'hash_matches_on_chain', 'token_address_matches', 'owner_matches', 'contracts_match'].every(k => checks[k] === true) ||
      !/^[a-f0-9]{64}$/i.test(result.card_sha256) || result.card_sha256 !== result.on_chain.metadata_hash_hex) {
    throw Error('The merchant badge or the anchored agent card did not verify')
  }
  return AccountAddress.toBase58(AccountAddress.fromBase58(result.on_chain.owner_account))
}

export async function readBadge(badge) {
  if (typeof badge !== 'string' || badge.length > 60) throw Error('Invalid badge')
  tokenAddressFromBase58(badge)
  const response = await fetch(resolver + encodeURIComponent(badge) + '?network=testnet', {signal: AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('Registry HTTP ' + response.status)
  return verifiedOwner(badge, await response.json())
}

export function normalizeTransfer(status) {
  if (status.status !== TransactionStatusEnum.Finalized) throw Error('Transaction is not finalized')
  const { summary, blockHash } = status.outcome
  if (!summary || !isKnown(summary) || summary.type !== TransactionSummaryType.AccountTransaction ||
      summary.transactionType !== TransactionKindString.TransferWithMemo) throw Error('Expected a successful CCD transfer with memo')
  return {
    hash: TransactionHash.toHexString(summary.hash),
    block: BlockHash.toHexString(blockHash),
    sender: AccountAddress.toBase58(summary.sender),
    recipient: AccountAddress.toBase58(summary.transfer.to),
    microCCD: summary.transfer.amount.microCcdAmount.toString(),
    memoHex: summary.memo.memo.toLowerCase()
  }
}

export function nodeClient() {
  return new ConcordiumGRPCNodeClient('grpc.testnet.concordium.com', 20000, credentials.createSsl(), {timeout: 12000})
}

export async function checkNetwork(client) {
  const status = await client.getConsensusStatus()
  if (BlockHash.toHexString(status.genesisBlock) !== genesis) throw Error('Unexpected Concordium genesis block')
  return {network: 'testnet', genesis, lastFinalizedBlock: BlockHash.toHexString(status.lastFinalizedBlock)}
}

export async function readTransfer(hash) {
  const client = nodeClient()
  await checkNetwork(client)
  return normalizeTransfer(await client.getBlockItemStatus(TransactionHash.fromHexString(hash)))
}
