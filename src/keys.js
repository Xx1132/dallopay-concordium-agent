// Load a testnet signing account from a Concordium Wallet "Export private key" JSON (or a bare
// ed25519 sign key hex plus an address). Keys stay in process memory; they are never logged.
import { AccountAddress, buildAccountSigner, parseWallet } from '@concordium/web-sdk'

export function loadAccount(secret, address) {
  if (!secret) return null
  const text = String(secret).trim()
  if (text.startsWith('{')) {
    const wallet = parseWallet(text)
    const addr = AccountAddress.toBase58(AccountAddress.fromBase58(wallet.value.address))
    if (wallet.environment && wallet.environment !== 'testnet') throw Error(`Refusing a ${wallet.environment} key: this service signs on testnet only`)
    if (address && address !== addr) throw Error('Key export belongs to a different account than configured')
    return {address: addr, signer: buildAccountSigner(wallet)}
  }
  if (!/^[0-9a-f]{64}$/i.test(text) || !address) throw Error('Provide a wallet export JSON, or a 32-byte hex sign key with its account address')
  return {address: AccountAddress.toBase58(AccountAddress.fromBase58(address)), signer: buildAccountSigner(text)}
}
