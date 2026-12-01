import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { readBadge } from './network.js'
import { openLedger, getInvoice, issue, reconcile } from './invoices.js'

const db = openLedger(process.env.DALLO_LEDGER ?? 'invoices.sqlite')
const server = new McpServer({name: 'dallopay-trusted-invoice', version: '0.1.0'})
const badgeSchema = z.string().min(10).max(60)
const refSchema = z.string().regex(/^DP-[0-9a-f-]{36}$/)
function tool(name, description, inputSchema, run) {
  server.registerTool(name, {description, inputSchema}, async (args) => {
    try {
      return {content: [{type:'text', text: JSON.stringify(await run(args))}]}
    } catch (error) {
      return {isError:true, content:[{type:'text', text:error.message}]}
    }
  })
}

tool('verify_merchant', 'Resolve an active merchant badge on Concordium testnet and return the registered owner.', {badge: badgeSchema},
  async ({badge}) => ({badge, recipient: await readBadge(badge), network:'testnet'}))
tool('issue_invoice', 'Create a CCD invoice payable to the registered badge owner. Return the exact wallet instructions.', {badge:badgeSchema, amountCCD:z.string().min(1).max(22)},
  ({badge, amountCCD}) => issue(db, badge, amountCCD))
tool('get_invoice', 'Read an existing local invoice and its receipt.', {reference:refSchema}, ({reference}) => getInvoice(db, reference))
tool('verify_payment', 'Read a finalized testnet transfer and verify its recipient, amount, and memo against a saved invoice.', {reference:refSchema, hash:z.string().regex(/^[a-f0-9]{64}$/i)},
  ({reference, hash}) => reconcile(db, reference, hash))
await server.connect(new StdioServerTransport())
