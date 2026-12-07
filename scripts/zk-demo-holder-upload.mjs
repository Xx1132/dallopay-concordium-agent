// Upload the testnet demo identity's commitment input to an agent deployment, so the demo page can
// answer Verify & Access requests for judges who have no Concordium identity. The input is built
// from the Test IDP identity object and its HD seed (testnet only); it is sent once over HTTPS to
// the admin endpoint and stored in the deployment's Durable Object, never in the repository.
//
//   AGENT_URL=https://… ADMIN_TOKEN_FILE=… SEED_FILE=… IDENTITY_FILE=… node scripts/zk-demo-holder-upload.mjs
import { readFileSync } from 'node:fs'
import { ConcordiumHdWallet, createIdentityCommitmentInputWithHdWallet } from '@concordium/web-sdk'
import { TESTNET } from '../src/config.js'

const agent = (process.env.AGENT_URL ?? 'http://localhost:8787').replace(/\/$/, '')
const token = readFileSync(process.env.ADMIN_TOKEN_FILE, 'utf8').trim()
const wallet = ConcordiumHdWallet.fromSeedPhrase(readFileSync(process.env.SEED_FILE, 'utf8').trim(), 'Testnet')
const idObject = JSON.parse(readFileSync(process.env.IDENTITY_FILE, 'utf8')).value
const idp = (await (await fetch(TESTNET.walletProxy + '/v1/ip_info')).json()).find(p => p.ipInfo.ipIdentity === Number(process.env.IDP_INDEX ?? 0))
if (idp.ipInfo.ipDescription.name !== 'Test IDP (Personal)') throw Error('Refusing: not the testnet Test IDP')
const input = createIdentityCommitmentInputWithHdWallet(idObject, idp, Number(process.env.IDENTITY_INDEX ?? 0), wallet)
const r = await fetch(agent + '/api/admin/zk-demo-holder', {method: 'PUT', headers: {'content-type': 'application/json', authorization: 'Bearer ' + token}, body: JSON.stringify(input)})
console.log(r.status, await r.text())
