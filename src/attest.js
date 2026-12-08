// Attestation keys: one 32-byte seed (Worker secret ATTESTATION_SEED, never logged) gives, through
// HKDF-SHA256 with a label per key, the agent's
//   - ML-DSA-65 (FIPS 204) post-quantum signing key, and an Ed25519 key beside it (hybrid),
//   - Solana devnet settlement treasury key (Ed25519),
//   - Base Sepolia settlement treasury key (secp256k1).
// A statement is signed as UTF-8("DalloPay attestation v1\n") || canonical JSON of the statement, with
// both algorithms. Anyone verifies with the public keys at /.well-known/attestation-keys.json; the
// ML-DSA-65 key fingerprint is also written on chain with a RegisterData transaction.
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'
import { ed25519 } from '@noble/curves/ed25519.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { canonicalJson, fromHex, toHex } from './util.js'
import { base58, evmAddress } from './cis8.js'

const enc = new TextEncoder()
export const ATTESTATION_PREFIX = 'DalloPay attestation v1\n'
export const KEY_ANCHOR_PREFIX = 'dallopay:pqkey:v1'

export const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s) }
export const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0))

const derive = (seed, label) => hkdf(sha256, seed, enc.encode('dallopay-concordium-agent'), enc.encode(label), 32)

export function deriveAttestationKeys(seedHex) {
  const seed = fromHex(String(seedHex ?? '').trim())
  if (seed.length !== 32) throw Error('ATTESTATION_SEED must be 32 bytes hex')
  const pq = ml_dsa65.keygen(derive(seed, 'attest/ml-dsa-65/v1'))
  const edSecret = derive(seed, 'attest/ed25519/v1')
  const solSecret = derive(seed, 'settle/solana-devnet/v1')
  const evmSecret = derive(seed, 'settle/base-sepolia/v1')
  const solPub = ed25519.getPublicKey(solSecret)
  const evmPub = toHex(secp256k1.getPublicKey(evmSecret, false))
  return {
    pq: {publicKey: pq.publicKey, secretKey: pq.secretKey, id: toHex(sha256(pq.publicKey))},
    ed: {publicKey: ed25519.getPublicKey(edSecret), secret: edSecret},
    solana: {secret: solSecret, publicKey: solPub, address: base58(solPub)},
    base: {secret: evmSecret, publicKeyHex: evmPub, address: evmAddress(evmPub)}
  }
}

export const statementBytes = statement => enc.encode(ATTESTATION_PREFIX + canonicalJson(statement))

/** Hybrid signature over a statement: ML-DSA-65 (post-quantum) and Ed25519 (classical). */
export function signStatement(keys, statement) {
  const msg = statementBytes(statement)
  return {
    statement,
    signatures: [
      {alg: 'ML-DSA-65', standard: 'FIPS 204', keyId: keys.pq.id, signature: b64(ml_dsa65.sign(msg, keys.pq.secretKey))},
      {alg: 'Ed25519', keyId: toHex(keys.ed.publicKey), signature: toHex(ed25519.sign(msg, keys.ed.secret))}
    ]
  }
}

/** Verify an attestation against published public keys. Both signatures must verify. */
export function verifyAttestation(attestation, {mldsa65PublicKey, ed25519PublicKey}) {
  const msg = statementBytes(attestation?.statement ?? null)
  const out = {mldsa65: false, ed25519: false}
  for (const s of attestation?.signatures ?? []) {
    try {
      if (s.alg === 'ML-DSA-65') out.mldsa65 = toHex(sha256(mldsa65PublicKey)) === s.keyId && ml_dsa65.verify(unb64(s.signature), msg, mldsa65PublicKey)
      if (s.alg === 'Ed25519') out.ed25519 = toHex(ed25519PublicKey) === s.keyId && ed25519.verify(fromHex(s.signature), msg, ed25519PublicKey)
    } catch { /* stays false */ }
  }
  return {...out, verified: out.mldsa65 && out.ed25519}
}

/** The bytes written on chain to pin the attestation keys (RegisterData, at most 256 bytes). */
export const keyAnchorBytes = keys => enc.encode(`${KEY_ANCHOR_PREFIX}:ML-DSA-65:${keys.pq.id}:Ed25519:${toHex(keys.ed.publicKey)}`)

export function publicAttestationKeys(keys, anchor = null) {
  return {
    purpose: 'DalloPay agent attestations: audit anchors and payment / settlement receipts',
    message: 'UTF-8("DalloPay attestation v1\\n") || canonical JSON of the statement (sorted keys)',
    mldsa65: {alg: 'ML-DSA-65', standard: 'FIPS 204 (context empty)', publicKey: b64(keys.pq.publicKey), sha256: keys.pq.id, bytes: keys.pq.publicKey.length},
    ed25519: {alg: 'Ed25519', publicKey: toHex(keys.ed.publicKey)},
    settlementTreasury: {solanaDevnet: keys.solana.address, baseSepoliaOwner: keys.base.address},
    onChainAnchor: anchor
  }
}
