// CIS-8 External Key Registry <12801,0>: bind DalloPay's Base (EVM) and Solana payout keys to the
// Concordium account that owns DalloPay's CIS-8004 badge. The external key signs the registry's
// canonical bytes (built by the official hosted MCP), and the Concordium owner submits
// CIS-8.registerExternalKey. Anyone can then call owner_of_key to prove the link.
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { ed25519 } from '@noble/curves/ed25519.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { AccountAddress, ContractAddress, CcdAmount, Energy, Parameter, ReceiveName, SequenceNumber, TransactionExpiry } from '@concordium/web-sdk'
import { Transaction } from '@concordium/web-sdk/transactions'
import { callRegistryTool, EXTERNAL_KEY_TYPES } from './registry.js'
import { TESTNET } from './config.js'
import { fromHex, toHex, nowSeconds, fetchJson } from './util.js'

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function base58(bytes) {
  let n = 0n
  for (const b of bytes) n = n * 256n + BigInt(b)
  let out = ''
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n }
  for (const b of bytes) { if (b !== 0) break; out = '1' + out }
  return out
}

export function evmAddress(uncompressedPubHex) {
  const pub = fromHex(uncompressedPubHex)
  if (pub.length !== 65 || pub[0] !== 4) throw Error('Expected an uncompressed secp256k1 public key')
  const hash = toHex(keccak_256(pub.slice(1))).slice(24)
  const check = toHex(keccak_256(new TextEncoder().encode(hash)))
  return '0x' + [...hash].map((c, i) => parseInt(check[i], 16) >= 8 ? c.toUpperCase() : c).join('')
}
export const solanaAddress = pubHex => base58(fromHex(pubHex))

export function generateSettlementKeys() {
  const evmSecret = secp256k1.utils.randomSecretKey()
  const solSecret = ed25519.utils.randomSecretKey()
  const evmPub = toHex(secp256k1.getPublicKey(evmSecret, false))
  const solPub = toHex(ed25519.getPublicKey(solSecret))
  return {
    base: {secretHex: toHex(evmSecret), publicKeyHex: evmPub, address: evmAddress(evmPub)},
    solana: {secretHex: toHex(solSecret), publicKeyHex: solPub, address: solanaAddress(solPub)}
  }
}

/** EIP-191 personal_sign: keccak256("\x19Ethereum Signed Message:\n" + len + msg), 65-byte r||s||v. */
export function personalSign(message, secretHex) {
  const prefix = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${message.length}`)
  const digest = keccak_256(new Uint8Array([...prefix, ...message]))
  const sig = secp256k1.sign(digest, fromHex(secretHex), {prehash: false, format: 'recovered'})
  // noble 'recovered' format is recovery||r||s; Ethereum wants r||s||v with v = 27 + recovery.
  return new Uint8Array([...sig.slice(1), 27 + sig[0]])
}
export const solanaSign = (message, secretHex) => ed25519.sign(message, fromHex(secretHex))

export async function canonicalBytes(kind, publicKeyHex, owner, tool = callRegistryTool) {
  const t = EXTERNAL_KEY_TYPES[kind]
  const r = await tool('build_cis8_canonical_bytes', {concordium_account: owner, external_namespace: t.namespace,
    external_key_namespace: t.namespace, external_key_type: t.key_type, external_public_key_hex: publicKeyHex, proof_scheme: t.proof_scheme})
  if (!r?.bytes_hex || r.genesis_hash !== TESTNET.genesis) throw Error('Unexpected canonical bytes response')
  return fromHex(r.bytes_hex)
}

/** Build the signed registerExternalKey parameter via the hosted MCP. */
export async function buildRegistration(kind, keys, owner, {metadata = [], tool = callRegistryTool} = {}) {
  const t = EXTERNAL_KEY_TYPES[kind]
  const k = keys[kind]
  const bytes = await canonicalBytes(kind, k.publicKeyHex, owner, tool)
  const signature = kind === 'base' ? personalSign(bytes, k.secretHex) : solanaSign(bytes, k.secretHex)
  const built = await tool('build_cis8_register', {sender: owner,
    external_key: {namespace: t.namespace, key_type: t.key_type, public_key_hex: k.publicKeyHex},
    proof: {scheme: t.proof_scheme, signature_hex: toHex(signature)},
    metadata: [{key: 'role', value: 'dallopay-settlement'}, {key: 'address', value: k.address}, ...metadata]})
  if (built?.receive_name !== 'CIS-8.registerExternalKey' || built.contract_address?.index !== Number(TESTNET.cis8.index)) throw Error('Unexpected CIS-8 payload')
  return {parameterHex: built.parameter_hex, receiveName: built.receive_name, signatureHex: toHex(signature), canonicalHex: toHex(bytes)}
}

/** Dry-run the contract call through the wallet-proxy (it invokes the contract) to get energy. */
export async function estimateUpdate({sender, parameterHex, receiveName, contract = TESTNET.cis8}) {
  const q = new URLSearchParams({type: 'update', sender, contractIndex: String(contract.index), contractSubindex: String(contract.subindex),
    receiveName, parameter: parameterHex, amount: '0', executionNRGBuffer: '30'})
  return fetchJson(`${TESTNET.walletProxy}/v0/transactionCost?${q}`)
}

export async function submitUpdate({chain, sender, signer, parameterHex, receiveName, energy, contract = TESTNET.cis8}) {
  const nonce = await (chain.reserveNonce ?? chain.nextNonce)(sender)
  const tx = Transaction.updateContract({
    amount: CcdAmount.zero(), address: ContractAddress.create(contract.index, contract.subindex),
    receiveName: ReceiveName.fromString(receiveName), message: Parameter.fromHexString(parameterHex)
  }, Energy.create(BigInt(energy)))
    .addMetadata({sender: AccountAddress.fromBase58(sender), nonce: SequenceNumber.create(nonce), expiry: TransactionExpiry.fromEpochSeconds(nowSeconds() + 300)})
    .build()
  return chain.submit(await Transaction.signAndFinalize(tx, signer))
}
