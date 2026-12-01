import test from 'node:test'
import assert from 'node:assert/strict'
import { AccountAddress, BlockHash, TransactionHash, CcdAmount, TransactionSummaryType } from '@concordium/web-sdk'
import { getInvoice, issue, memoFor, openLedger, parseAmount, reconcile } from '../src/invoices.js'
import { chain, checkNetwork, genesis, normalizeTransfer, verifiedOwner } from '../src/network.js'

const address = byte => AccountAddress.toBase58(AccountAddress.fromBuffer(new Uint8Array(32).fill(byte)))
const recipient = address(1), payer = address(2), hash = 'a'.repeat(64), block = 'b'.repeat(64)
const badge = 'JyP9Vc2FiZzHLG8iQxSuC'
const card = {
  token_address:badge, network:'testnet', expected:{chain, contracts:{cis8004:'12802,0'}}, badge_valid:true,
  on_chain:{status:'Active', owner_account:recipient, metadata_hash_hex:hash}, card_sha256:hash,
  checks:{on_chain_agent_found:true, status_active:true, card_fetched:true, hash_matches_on_chain:true, token_address_matches:true, owner_matches:true, contracts_match:true}
}
async function setup(t) {
  const db = openLedger(':memory:')
  t.after(() => db.close())
  const badgeLookup = async () => recipient
  const invoice = await issue(db, badge, '0.055', badgeLookup)
  const tx = {hash, block, sender:payer, recipient, microCCD:'55000', memoHex:invoice.memoHex}
  const settle = (changes = {}, owner = recipient) => reconcile(db, invoice.ref, hash, async () => owner, async () => ({...tx, ...changes}))
  return {db, invoice, tx, settle, badgeLookup}
}
test('parse CCD amounts without floating point', () => {
  for (const [input, expected] of [['0.000001','1'],['10.010','10010000'],['18446744073709.551615','18446744073709551615']]) assert.equal(parseAmount(input), expected)
  for (const v of ['1e5','01','1.0000001','-2','0','18446744073709.551616',1,{}]) assert.throws(() => parseAmount(v))
})
test('badge owner comes from the official testnet record with its anchored card', () => {
  assert.equal(verifiedOwner(badge, card), recipient)
  for (const diff of [{network:'mainnet'},{expected:{chain,contracts:{cis8004:'3,0'}}},{token_address:'other'},{badge_valid:false},{card_sha256:block},{on_chain:{...card.on_chain,status:'Revoked'}},{checks:{...card.checks, chain_matches:false}},{checks:{...card.checks, owner_matches:false}}]) {
    assert.throws(() => verifiedOwner(badge, {...card,...diff}))
  }
  assert.throws(() => verifiedOwner('Mf22soLh1NuZYFgBK8iSs', card))
})
test('genesis is checked before trusting a node', async () => {
  const response = h => ({getConsensusStatus:async () => ({genesisBlock:BlockHash.fromHexString(h),lastFinalizedBlock:BlockHash.fromHexString(block)})})
  assert.equal((await checkNetwork(response(genesis))).lastFinalizedBlock, block)
  await assert.rejects(checkNetwork(response(block)), /genesis/)
})
test('normalizes SDK transfer-with-memo types and rejects nonfinal, failed and unknown items', () => {
  const summary = {hash:TransactionHash.fromHexString(hash), type:TransactionSummaryType.AccountTransaction, transactionType:'transferWithMemo',
    sender:AccountAddress.fromBase58(payer), transfer:{to:AccountAddress.fromBase58(recipient), amount:CcdAmount.fromMicroCcd(55000n)}, memo:{memo:'CAFE'}}
  const status = {status:'finalized', outcome:{blockHash:BlockHash.fromHexString(block),summary}}
  assert.deepEqual(normalizeTransfer(status), {hash,block,sender:payer,recipient,microCCD:'55000',memoHex:'cafe'})
  for (const s of [{status:'committed'}, {status:'received'}, {...status,outcome:{summary:null}}, {...status,outcome:{summary:{...summary,transactionType:'failed'}}}]) assert.throws(() => normalizeTransfer(s))
})
test('matching transfer produces persistent evidence and replay returns the original receipt', async t => {
  const {db, invoice, settle} = await setup(t)
  assert.match(invoice.ref, /^DP-/)
  assert.equal(memoFor(invoice.ref), '7827'+Buffer.from(invoice.ref).toString('hex'))
  assert.equal(invoice.status, 'OPEN')
  const receipt = await settle()
  assert.equal(receipt.status, 'PAID')
  assert.equal(receipt.explorer, 'https://ccdexplorer.io/testnet/transaction/'+hash)
  assert.deepEqual(await settle(), receipt)
  assert.deepEqual(getInvoice(db, invoice.ref), receipt)
  await assert.rejects(reconcile(db,invoice.ref,block), /already paid/)
})
test('incorrect or ambiguous evidence never closes the invoice', async t => {
  const {db, invoice, settle} = await setup(t)
  for (const [changes, error] of [[{hash:block},/evidence/],[{recipient:payer},/Recipient/],[{sender:recipient},/Self/],[{microCCD:'55001'},/Amount/],[{memoHex:'00'},/memo/],[{block:'aa'},/evidence/]]) await assert.rejects(settle(changes),error)
  const alias = AccountAddress.toBase58(AccountAddress.getAlias(AccountAddress.fromBase58(recipient), 99))
  await assert.rejects(settle({sender:alias}), /Self/)
  await assert.rejects(settle({},payer), /ownership/)
  assert.equal(getInvoice(db, invoice.ref).status, 'OPEN')
})
test('sibling invoice cannot claim an existing reference or transaction', async t => {
  const {db, invoice, tx, settle, badgeLookup} = await setup(t)
  const sibling = await issue(db,badge,'0.055',badgeLookup)
  assert.notEqual(invoice.ref,sibling.ref)
  await settle()
  await assert.rejects(reconcile(db,sibling.ref,hash,badgeLookup,async()=>tx),/memo/)
  await assert.rejects(reconcile(db,sibling.ref,hash,badgeLookup,async()=>({...tx,memoHex:sibling.memoHex})),/UNIQUE/)
  assert.equal(getInvoice(db,sibling.ref).status,'OPEN')
})
test('competing calls can only finalize once', async t => {
  const {db, invoice, tx, badgeLookup} = await setup(t)
  const results = await Promise.allSettled([hash,block].map(h => reconcile(db,invoice.ref,h,badgeLookup,async()=>({...tx,hash:h}))))
  assert.equal(results.filter(r => r.status === 'fulfilled').length,1)
})
