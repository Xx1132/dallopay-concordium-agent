#!/usr/bin/env node
// Bin entry of x402-guard (npx, npm scripts, the GitHub Action). The library is x402-guard.mjs.
import { main } from './x402-guard.mjs'
process.exit(await main(process.argv.slice(2)))
