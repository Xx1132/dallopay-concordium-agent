// Node runtime for the same app: `npm start`. Uses node:sqlite and a gRPC node client.
// Keys come from files (Concordium Wallet "Export private key" JSON), never from the repository:
//   SPONSOR_KEY_FILE=.secrets/sponsor.export PAYER_KEY_FILE=.secrets/payer.export npm start
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs'
import { createApp } from './app.js'
import { createStore, sqliteAdapter } from './store.js'
import { createChain } from './chain.js'
import { loadAccount } from './keys.js'
import { TESTNET } from './config.js'
import * as zk from './zk.js'

const read = f => f ? readFileSync(f, 'utf8') : undefined
const port = Number(process.env.PORT ?? 8787)
const publicUrl = (process.env.PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/$/, '')
const grpcClient = process.env.CCD_TRANSPORT === 'grpc-web' ? undefined
  : new ConcordiumGRPCNodeClient(TESTNET.grpc.host, TESTNET.grpc.port, credentials.createSsl(), {timeout: 15000})

export const app = createApp({
  store: createStore(sqliteAdapter(new DatabaseSync(process.env.DALLO_DB ?? 'dallopay.sqlite'))),
  chain: createChain({grpcClient, preferWalletProxy: process.env.CCD_TRANSPORT === 'wallet-proxy'}),
  sponsor: loadAccount(read(process.env.SPONSOR_KEY_FILE), process.env.SPONSOR_ADDRESS),
  payer: loadAccount(read(process.env.PAYER_KEY_FILE), process.env.PAYER_ADDRESS),
  publicUrl,
  settlementKeys: {base: process.env.SETTLEMENT_BASE_PUB, solana: process.env.SETTLEMENT_SOLANA_PUB},
  zk,
  adminToken: process.env.ADMIN_TOKEN || null,
  attestationSeed: read(process.env.ATTESTATION_SEED_FILE) ?? null
})

createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const body = chunks.length ? Buffer.concat(chunks) : undefined
  const request = new Request(publicUrl + req.url, {method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body})
  const response = await app.fetch(request)
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port, () => console.log(`DalloPay agent on ${publicUrl} (feePayer ${app.facilitator?.feePayer ?? 'not configured'})`))
