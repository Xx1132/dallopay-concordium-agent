// Create a local Agent Card from the public testnet badge. This command never signs or broadcasts.
// node scripts/prepare-testnet-card.js BADGE out.json [published-git-commit-url]
// Reuse the same command with the raw, commit-pinned HTTPS URL to check the hosted bytes.
import {createHash} from 'node:crypto'
import {readFile, writeFile} from 'node:fs/promises'
import {AccountAddress, tokenAddressFromBase58} from '@concordium/web-sdk'
import {chain} from '../src/network.js'

const [badge, output, published] = process.argv.slice(2)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
async function get(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(20000), redirect: 'error'})
  if (!response.ok) throw Error('HTTP ' + response.status + ' from ' + url)
  return response
}

async function prepare() {
  if (!badge || !output) throw Error('Usage: node scripts/prepare-testnet-card.js BADGE out.json [published-git-commit-url]')
  const {contract} = tokenAddressFromBase58(badge)
  if (contract.index !== 12802n || contract.subindex !== 0n) throw Error('Expected an official Concordium testnet registry badge')
  const result = await (await get('https://agent-registry-mcp.concordium.com/v1/get-badge-JSON/' + encodeURIComponent(badge) + '?network=testnet')).json()
  const {extension, registrations_entry: entry} = result
  const owner = AccountAddress.toBase58(AccountAddress.fromBase58(result.owner_account))
  const registry = chain + ':12802.0'
  if (result.network !== 'testnet' || result.status !== 'Active' || result.token_address !== badge ||
      extension?.uri !== 'https://docs.concordium.com/a2a-extensions/concordium-badge/v1' ||
      extension.params?.tokenAddress !== chain + '/cis-2:' + badge || extension.params?.owner?.account !== chain + ':' + owner ||
      extension.params?.contracts?.cis8004 !== registry || entry?.agentRegistry !== registry ||
      !Number.isSafeInteger(entry.agentId) || entry.agentId !== result.token_id) throw Error('Unexpected registry identity or badge metadata')
  const template = JSON.parse(await readFile(new URL('../public/agent-card.json', import.meta.url), 'utf8'))
  const extensions = template.capabilities?.extensions ?? []
  template.capabilities = {...template.capabilities, extensions: [...extensions.filter(e => e.uri !== extension.uri), extension]}
  template.registrations = [...(template.registrations ?? []).filter(e => e.agentRegistry !== registry), entry]
  delete template.concordium
  const bytes = Buffer.from(JSON.stringify(template, null, 2) + '\n', 'utf8')
  // Preserve an existing artifact if the user supplies the wrong path.
  try { await writeFile(output, bytes, {flag: 'wx'}) }
  catch (error) {
    if (error.code !== 'EEXIST') throw error
    if (!(await readFile(output)).equals(bytes)) throw Error('Output already exists with different bytes. Choose a new path.')
  }
  const report = {badge, registeredOwner: owner, currentlyRegisteredURI: result.agent_uri, file: output, fileSha256: digest(bytes)}
  if (published) {
    if (!/^https:\/\/raw\.githubusercontent\.com\/Xx1132\/dallopay-concordium-agent\/[a-f0-9]{40}\/public\/[A-Za-z0-9_-]+\.json$/.test(published)) throw Error('Use the raw GitHub URL of your public card pinned to a full commit SHA')
    const served = Buffer.from(await (await get(published)).arrayBuffer())
    if (!served.equals(bytes)) throw Error('The published card differs from the local card')
    report.verifiedAgentURI = published
    report.verifiedPublishedSha256 = digest(served)
  }
  console.log(JSON.stringify(report, null, 2))
}

try { await prepare() }
catch (error) { console.error(error.message); process.exitCode = 1 }
