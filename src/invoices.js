import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { AccountAddress } from '@concordium/web-sdk'
import { readBadge, readTransfer } from './network.js'

export function openLedger(filename) {
  const db = new DatabaseSync(filename)
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS invoices (
      ref TEXT PRIMARY KEY, badge TEXT NOT NULL, recipient TEXT NOT NULL,
      microCCD TEXT NOT NULL, created TEXT NOT NULL, hash TEXT UNIQUE,
      block TEXT, sender TEXT, settled TEXT
    ) STRICT;`)
  return db
}

export function parseAmount(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,13})(\.\d{1,6})?$/.test(value)) throw Error('Use a positive CCD amount with at most six decimal places')
  const [whole, fraction = ''] = value.split('.')
  const units = BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'))
  if (units <= 0n || units > 18446744073709551615n) throw Error('Amount outside CCD range')
  return units.toString()
}

export function memoFor(ref) {
  // Concordium wallets encode a text memo as a CBOR text string.
  const data = Buffer.from(ref, 'utf8')
  if (data.length !== 39) throw Error('Invalid invoice reference length')
  return Buffer.concat([Buffer.from([0x78, data.length]), data]).toString('hex')
}

export function getInvoice(db, ref) {
  const invoice = db.prepare('SELECT * FROM invoices WHERE ref=?').get(ref)
  if (!invoice) throw Error('Unknown invoice')
  return {...invoice, status: invoice.hash ? 'PAID' : 'OPEN', network: 'testnet',
    memoText: ref, memoHex: memoFor(ref), explorer: invoice.hash ? 'https://ccdexplorer.io/testnet/transaction/' + invoice.hash : null}
}

export async function issue(db, badge, amount, badgeLookup = readBadge) {
  const microCCD = parseAmount(amount)
  const recipient = await badgeLookup(badge)
  AccountAddress.fromBase58(recipient)
  const ref = 'DP-' + randomUUID()
  db.prepare('INSERT INTO invoices(ref,badge,recipient,microCCD,created) VALUES (?,?,?,?,?)')
    .run(ref, badge, recipient, microCCD, new Date().toISOString())
  return getInvoice(db, ref)
}

export async function reconcile(db, ref, hash, badgeLookup = readBadge, transferLookup = readTransfer) {
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/i.test(hash)) throw Error('Expected a 64-character transaction hash')
  hash = hash.toLowerCase()
  const invoice = getInvoice(db, ref)
  if (invoice.hash === hash) return invoice
  if (invoice.hash) throw Error('Invoice already paid by another transaction')
  const [owner, tx] = await Promise.all([badgeLookup(invoice.badge), transferLookup(hash)])
  if (owner !== invoice.recipient) throw Error('Registered merchant ownership changed')
  if (tx.hash !== hash || !/^[a-f0-9]{64}$/.test(tx.block)) throw Error('Invalid finalized evidence')
  if (tx.recipient !== invoice.recipient) throw Error('Recipient mismatch')
  if (AccountAddress.isAlias(AccountAddress.fromBase58(tx.sender), AccountAddress.fromBase58(invoice.recipient))) throw Error('Self-payments are ineligible')
  if (tx.microCCD !== invoice.microCCD) throw Error('Amount mismatch')
  if (tx.memoHex !== invoice.memoHex) throw Error('Invoice memo mismatch')
  // One atomic write. A unique transaction hash prevents payment reuse across orders.
  db.prepare('UPDATE invoices SET hash=?, block=?, sender=?, settled=? WHERE ref=? AND hash IS NULL')
    .run(hash, tx.block, tx.sender, new Date().toISOString(), ref)
  const receipt = getInvoice(db, ref)
  if (receipt.hash !== hash) throw Error('Invoice already paid by another transaction')
  return receipt
}
