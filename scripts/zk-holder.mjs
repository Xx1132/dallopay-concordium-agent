// Holder side of Concordium ID / Verify & Access, for the testnet demo identity (Test IDP).
// Asks the agent for an anchored VerificationRequestV1, builds a zero-knowledge presentation
// from the identity object and the HD seed (no attribute is revealed: only "dob in range"),
// and submits it to /api/zk/verify. The seed and identity stay in files outside the repository.
//
//   AGENT_URL=http://localhost:8787 SEED_FILE=../keys/seed-phrase.txt IDENTITY_FILE=../keys/identity.json \
//   node scripts/zk-holder.mjs
import { readFileSync } from 'node:fs'
import { ConcordiumHdWallet, createIdentityCommitmentInputWithHdWallet } from '@concordium/web-sdk'
import { VerificationRequestV1, VerifiablePresentationV1 } from '@concordium/web-sdk/wasm'
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs'
import { TESTNET } from '../src/config.js'

const agent = (process.env.AGENT_URL ?? 'http://localhost:8787').replace(/\/$/, '')
const IDP_INDEX = Number(process.env.IDP_INDEX ?? 0), IDENTITY_INDEX = Number(process.env.IDENTITY_INDEX ?? 0)
const wallet = ConcordiumHdWallet.fromSeedPhrase(readFileSync(process.env.SEED_FILE, 'utf8').trim(), 'Testnet')
const idObject = JSON.parse(readFileSync(process.env.IDENTITY_FILE, 'utf8')).value
const idps = await (await fetch(TESTNET.walletProxy + '/v1/ip_info')).json()
const idp = idps.find(p => p.ipInfo.ipIdentity === IDP_INDEX)
const grpc = new ConcordiumGRPCNodeClient(TESTNET.grpc.host, TESTNET.grpc.port, credentials.createSsl(), {timeout: 20000})

const post = async (path, body) => {
  const r = await fetch(agent + path, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)})
  const j = await r.json()
  if (!r.ok) throw Error(`${path} ${r.status} ${JSON.stringify(j).slice(0, 400)}`)
  return j
}

const asked = await post('/api/zk/request', {purpose: process.env.PURPOSE ?? 'merchant-settlement'})
console.log(JSON.stringify({step: 'request', sessionId: asked.sessionId, requestAnchorTx: asked.requestAnchorTx, explorer: asked.explorer}))

const request = VerificationRequestV1.fromJSON(asked.request)
const claims = request.subjectClaims.map(c => VerifiablePresentationV1.createIdentityClaims('Testnet', IDP_INDEX, c.statements))
const input = createIdentityCommitmentInputWithHdWallet(idObject, idp, IDENTITY_INDEX, wallet)
const presentation = await VerifiablePresentationV1.createFromAnchor(grpc, request, claims, [input], [])
const json = presentation.toJSON()
console.log(JSON.stringify({step: 'presentation', bytes: JSON.stringify(json).length, revealsAttributes: JSON.stringify(json).includes('"19810320"')}))

const verified = await post('/api/zk/verify', {sessionId: asked.sessionId, presentation: json})
console.log(JSON.stringify({step: 'verified', ...verified}))
