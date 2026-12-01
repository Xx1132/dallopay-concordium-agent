import { cp, mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { compile } from './compiler.mjs';
import { keccak256 } from 'ethers';
import { captureReplay } from '../test/local-chain.mjs';

const { input, abi, bytecode, runtime } = await compile('contracts/InvoiceBook.sol', 'InvoiceBook');
await mkdir('dist', { recursive: true });
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/replay.json', JSON.stringify(await captureReplay(), null, 2));
await Promise.all([
  writeFile('dist/InvoiceBook.standard.json', JSON.stringify(input, null, 2)),
  cp('web/index.html', 'dist/index.html'),
  cp('web/style.css', 'dist/style.css'),
  build({
    entryPoints: ['web/app.js'], outfile: 'dist/app.js', bundle: true, format: 'esm',
    target: ['es2022'], minify: true, legalComments: 'eof',
    define: { __INVOICE_ARTIFACT__: JSON.stringify({ abi, bytecode, runtimeHash: keccak256(runtime) }) }
  })
]);
