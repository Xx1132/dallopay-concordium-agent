// Remote MCP over Streamable HTTP (stateless, JSON responses) at /mcp.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { registerTools } from './tools.js'

export async function handleMcp(request, api) {
  if (request.method === 'GET') {
    return new Response(JSON.stringify({name: 'dallopay-trusted-payment-agent', transport: 'streamable-http (stateless, JSON)', usage: 'POST JSON-RPC 2.0 here: initialize, tools/list, tools/call'}), {status: 200, headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}})
  }
  const server = new McpServer({name: 'dallopay-trusted-payment-agent', version: '1.0.0'})
  registerTools(server, api)
  const transport = new WebStandardStreamableHTTPServerTransport({sessionIdGenerator: undefined, enableJsonResponse: true})
  await server.connect(transport)
  const response = await transport.handleRequest(request)
  const headers = new Headers(response.headers)
  headers.set('access-control-allow-origin', '*')
  return new Response(response.body, {status: response.status, headers})
}
