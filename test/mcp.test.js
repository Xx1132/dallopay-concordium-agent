import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'

test('stdio agent exposes all four tools and surfaces protocol errors without network access', async () => {
  const client = new Client({name:'dallopay-integration-test',version:'0.1.0'})
  const transport = new StdioClientTransport({command:process.execPath, args:[fileURLToPath(new URL('../src/mcp.js', import.meta.url))], env:{DALLO_LEDGER:':memory:'}})
  try {
    await client.connect(transport)
    const {tools} = await client.listTools()
    assert.deepEqual(tools.map(t => t.name).sort(), ['get_invoice','issue_invoice','verify_merchant','verify_payment'])
    const response = await client.callTool({name:'get_invoice',arguments:{reference:'DP-00000000-0000-4000-8000-000000000001'}})
    assert.equal(response.isError,true)
    assert.equal(response.content[0].text,'Unknown invoice')
  } finally { await client.close() }
})
