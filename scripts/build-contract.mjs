// Compiles contracts/DalloTestSettlementDollar.sol with the pinned solc and writes
// contracts/build/DalloTestSettlementDollar.json (abi, creation bytecode, compiler settings, metadata).
//   node scripts/build-contract.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const solc = createRequire(import.meta.url)('solc')

const file = 'DalloTestSettlementDollar.sol'
const source = readFileSync('contracts/' + file, 'utf8').replace(/\r\n/g, '\n')
const settings = {optimizer: {enabled: true, runs: 200}, evmVersion: 'paris', outputSelection: {'*': {'*': ['abi', 'evm.bytecode.object', 'metadata']}}}
const out = JSON.parse(solc.compile(JSON.stringify({language: 'Solidity', sources: {[file]: {content: source}}, settings})))
const errors = (out.errors ?? []).filter(e => e.severity === 'error')
if (errors.length) throw Error(errors.map(e => e.formattedMessage).join('\n'))
const c = out.contracts[file].DalloTestSettlementDollar
mkdirSync('contracts/build', {recursive: true})
writeFileSync('contracts/build/DalloTestSettlementDollar.json', JSON.stringify({contract: 'DalloTestSettlementDollar', compiler: solc.version(), settings: {optimizer: settings.optimizer, evmVersion: settings.evmVersion},
  abi: c.abi, bytecode: '0x' + c.evm.bytecode.object, metadata: c.metadata}, null, 1) + '\n')
console.log(solc.version(), 'bytecode bytes', c.evm.bytecode.object.length / 2)
