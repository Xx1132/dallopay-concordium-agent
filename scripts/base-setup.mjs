// One-time Base Sepolia setup for cross-chain settlement: deploys DalloPay's settlement treasury account
// (ERC-4337 SimpleAccount, counterfactual) and the DalloTestSettlementDollar token (CREATE2), both in one
// sponsored user operation. The seed comes from a file and is never printed.
//   ATTESTATION_SEED_FILE=… node scripts/base-setup.mjs
import { readFileSync } from 'node:fs'
import { deriveAttestationKeys } from '../src/attest.js'
import { createEvm, BASE_SEPOLIA } from '../src/evm.js'
import { AA, createAa, encode, tokenAddress, tokenDeployCall } from '../src/aa.js'

const keys = deriveAttestationKeys(readFileSync(process.env.ATTESTATION_SEED_FILE, 'utf8'))
const build = JSON.parse(readFileSync('contracts/build/DalloTestSettlementDollar.json', 'utf8'))
const evm = createEvm(), aa = createAa({evm})
const owner = keys.base.address
const account = await aa.accountAddress(owner)
const token = tokenAddress(build.bytecode, account)
console.log(JSON.stringify({owner, treasuryAccount: account, token, accountDeployed: await aa.deployed(account), tokenDeployed: await aa.deployed(token)}))
if (!(await aa.deployed(token))) {
  const r = await aa.send({ownerSecret: keys.base.secret, owner, sender: account, callData: encode.execute(AA.deployer, 0n, tokenDeployCall(build.bytecode, account))})
  console.log(JSON.stringify({...r, explorer: r.txHash ? BASE_SEPOLIA.explorer(r.txHash) : null}))
  console.log(JSON.stringify({accountDeployed: await aa.deployed(account), tokenDeployed: await aa.deployed(token)}))
}
process.exit(0)
