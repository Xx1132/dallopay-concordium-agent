import test from 'node:test';
import assert from 'node:assert/strict';
import { ZeroAddress, ZeroHash, id } from 'ethers';
import { localChain } from './local-chain.mjs';
import { TOKEN } from '../web/network.js';

test('InvoiceBook payment lifecycle on a local EVM', async t => {
  const {raw,ledger,asset,merchant,payer,other,amount,until,issue,invoiceId} = await localChain();
  const registry = await ledger.getAddress();
  let inv;
  const expectError = async (call,name) => {
    await assert.rejects(call, e => {
      const data = e.data || e.info?.error?.data?.result;
      return !!data && ledger.interface.parseError(data)?.name === name;
    });
  };
  try {
    await t.test('pins the official test token and respects six-decimal base units', async () => {
      assert.equal(await ledger.token(),TOKEN); assert.equal(await asset.decimals(),6n); assert.equal(amount,1250000n);
    });
    await t.test('binds the exact amount and expiry to the issuing merchant', async () => {
      inv = await issue('PAY-1');
      const result = await ledger.invoices(inv);
      assert.equal(result.merchant,merchant.address); assert.equal(result.amount,amount);
      assert.equal(result.expiresAt,BigInt(until)); assert.equal(result.payer,ZeroAddress);
    });
    await t.test('rejects zero amount, blank reference hash and expired issue', async () => {
      await expectError(ledger.issue.staticCall(id('bad'),0,until),'InvalidInvoice');
      await expectError(ledger.issue.staticCall(ZeroHash,amount,until),'InvalidInvoice');
      await expectError(ledger.issue.staticCall(id('late'),amount,1),'InvalidInvoice');
    });
    await t.test('prevents reusing a reference for the same merchant', async () => {
      await expectError(ledger.issue.staticCall(id('PAY-1'),amount,until),'AlreadyIssued');
    });
    await t.test('keeps independent merchants’ references separate', async () => {
      await (await ledger.connect(other).issue(id('PAY-1'),amount,until)).wait();
      assert.notEqual(invoiceId('PAY-1',other),inv);
      assert.equal((await ledger.invoices(invoiceId('PAY-1',other))).merchant,other.address);
    });
    await t.test('rejects unknown invoices and merchant self-payment', async () => {
      await expectError(ledger.connect(payer).pay.staticCall(ZeroHash),'InvalidInvoice');
      await expectError(ledger.pay.staticCall(inv),'SelfPayment');
    });
    await t.test('rolls back a mined failed transfer without marking it paid', async () => {
      await expectError(ledger.connect(payer).pay.staticCall(inv),'TransferFailed');
      const tx = await ledger.connect(payer).pay(inv,{gasLimit:200000});
      await assert.rejects(tx.wait());
      assert.equal((await ledger.invoices(inv)).payer,ZeroAddress);
    });
    await t.test('rejects an insufficient allowance', async () => {
      await (await asset.approve(registry,amount-1n)).wait();
      await expectError(ledger.connect(payer).pay.staticCall(inv),'TransferFailed');
    });
    await t.test('transfers direct to merchant and emits the matching receipt', async () => {
      await (await asset.approve(registry,amount)).wait();
      const receipt = await (await ledger.connect(payer).pay(inv)).wait();
      assert.equal(await asset.balanceOf(merchant.address),amount);
      assert.equal(await asset.balanceOf(registry),0n);
      assert.equal(await asset.allowance(payer.address,registry),0n);
      const result = await ledger.invoices(inv);
      assert.equal(result.payer,payer.address); assert.equal(result.paidBlock,BigInt(receipt.blockNumber));
      const events = await ledger.queryFilter(ledger.filters.Settled(inv,merchant.address,payer.address),receipt.blockNumber,receipt.blockNumber);
      assert.equal(events.length,1); assert.equal(events[0].transactionHash,receipt.hash);
      assert.equal(events[0].args.amount,amount);
    });
    await t.test('rejects a second payer for a settled invoice', async () => {
      await expectError(ledger.connect(other).pay.staticCall(inv),'AlreadyPaid');
    });
    await t.test('rejects late payments', async () => {
      const late = await issue('EXP');
      await raw.request({method:'evm_increaseTime',params:[86400]}); await raw.request({method:'evm_mine',params:[]});
      await expectError(ledger.connect(payer).pay.staticCall(late),'Expired');
    });
  } finally { await raw.disconnect(); }
});
