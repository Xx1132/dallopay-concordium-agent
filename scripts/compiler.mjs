import { readFile } from 'node:fs/promises';
import solc from 'solc';

export async function compile(path, name) {
  const source = await readFile(path, 'utf8');
  const input = {
    language: 'Solidity',
    sources: { [path]: { content: source } },
    settings: {
      optimizer: { enabled: true, runs: 200 }, evmVersion: 'paris',
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } }
    }
  };
  const out = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (out.errors ?? []).filter(x => x.severity === 'error');
  if (errors.length) throw Error(errors.map(x => x.formattedMessage).join('\n'));
  const contract = out.contracts[path][name];
  return {
    input, abi: contract.abi,
    bytecode: '0x' + contract.evm.bytecode.object,
    runtime: '0x' + contract.evm.deployedBytecode.object
  };
}
