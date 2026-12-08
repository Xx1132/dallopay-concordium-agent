// Cloudflare Worker entry. All requests go to one SQLite-backed Durable Object so invoice state,
// nonces and the audit chain are strongly consistent (single writer).
import { DurableObject } from 'cloudflare:workers'
import { createApp } from './app.js'
import { createStore } from './store.js'
import { createChain } from './chain.js'
import { loadAccount } from './keys.js'
import * as zk from './zk.js'

export class DalloPayAgent extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const sql = {all: (q, ...p) => ctx.storage.sql.exec(q, ...p).toArray()}
    this.app = createApp({
      store: createStore(sql),
      chain: createChain(),
      sponsor: loadAccount(env.SPONSOR_KEY, env.SPONSOR_ADDRESS),
      payer: loadAccount(env.PAYER_KEY, env.PAYER_ADDRESS),
      publicUrl: env.PUBLIC_URL,
      settlementKeys: {base: env.SETTLEMENT_BASE_PUB || undefined, solana: env.SETTLEMENT_SOLANA_PUB || undefined},
      zk,
      adminToken: env.ADMIN_TOKEN || null,
      attestationSeed: env.ATTESTATION_SEED || null,
      background: p => ctx.waitUntil(p)
    })
  }
  fetch(request) { return this.app.fetch(request) }
}

export default {
  async fetch(request, env) {
    const stub = env.AGENT.get(env.AGENT.idFromName('dallopay-main'))
    return stub.fetch(request)
  }
}
