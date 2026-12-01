import { AccountAddress } from '@concordium/web-sdk'
import { issue, openLedger, reconcile } from './invoices.js'

const db = openLedger(':memory:')
const address = byte => AccountAddress.toBase58(AccountAddress.fromBuffer(new Uint8Array(32).fill(byte)))
// Only this demo injects fixtures. CLI and MCP commands always use the network adapters.
const badgeLookup = async () => address(8)
try {
  console.log('LOCAL FIXTURE · simulated settlement · no broadcast or explorer evidence')
  const invoice = await issue(db, 'fixture-badge', '1.25', badgeLookup)
  console.log('OPEN    ', invoice.ref, '· 1.25 test CCD')
  const tx = {hash: 'a'.repeat(64), block: 'b'.repeat(64), recipient: invoice.recipient,
    sender: address(7), microCCD: '1250000', memoHex: invoice.memoHex}
  try { await reconcile(db, invoice.ref, tx.hash, badgeLookup, async () => ({...tx, microCCD: '125000'})) }
  catch (error) { console.log('REFUSED ', error.message, '· invoice remains open') }
  const receipt = await reconcile(db, invoice.ref, tx.hash, badgeLookup, async () => tx)
  console.log('MATCHED ', receipt.status, '· recipient, amount and memo match')
  const retry = await reconcile(db, invoice.ref, tx.hash, badgeLookup, async () => tx)
  console.log('RETRY   ', retry.settled === receipt.settled ? 'same stored receipt' : 'unexpected change')
} finally { db.close() }
