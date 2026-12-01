import { openLedger, issue, reconcile, getInvoice } from './invoices.js'
import { readBadge, checkNetwork, nodeClient } from './network.js'

const [command, first, second] = process.argv.slice(2)
async function run() {
  if (command === 'network') return checkNetwork(nodeClient())
  if (command === 'badge') return {badge: first, registeredOwner: await readBadge(first), network: 'testnet'}
  if (!['issue','show','verify'].includes(command)) throw Error('Usage: agent network | badge BADGE | issue BADGE CCD | show REFERENCE | verify REFERENCE TX_HASH')
  const db = openLedger(process.env.DALLO_LEDGER ?? 'invoices.sqlite')
  try {
    if (command === 'issue') return await issue(db, first, second)
    if (command === 'show') return getInvoice(db, first)
    return await reconcile(db, first, second)
  } finally { db.close() }
}
try { console.log(JSON.stringify(await run(), null, 2)) }
catch (error) { console.error(error.message); process.exitCode = 1 }
