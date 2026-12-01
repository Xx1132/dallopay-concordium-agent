import ganache from 'ganache';
import { AbiCoder, BrowserProvider, Contract, ContractFactory, formatUnits, id, keccak256, parseUnits } from 'ethers';
import { compile } from '../scripts/compiler.mjs';
import { TOKEN } from '../web/network.js';

export async function localChain() {
  const raw = ganache.provider({logging:{quiet:true},chain:{chainId:31337,hardfork:'shanghai',time:new Date('2026-12-01T00:00:00Z')},
    wallet:{deterministic:true,totalAccounts:4},miner:{timestampIncrement:1}});
  const provider = new BrowserProvider(raw, undefined, {cacheTimeout:-1});
  provider.pollingInterval = 25;
  const [merchant, payer, other] = await Promise.all([0,1,2].map(i=>provider.getSigner(i)));
  const [book, token] = await Promise.all([
    compile('contracts/InvoiceBook.sol','InvoiceBook'),compile('test/TestToken.sol','TestToken')
  ]);
  await raw.request({method:'evm_setAccountCode',params:[TOKEN,token.runtime]});
  const ledger = await new ContractFactory(book.abi,book.bytecode,merchant).deploy();
  await ledger.waitForDeployment();
  const asset = new Contract(TOKEN,token.abi,payer);
  const amount = parseUnits('1.25',6);
  const until = (await provider.getBlock('latest')).timestamp+86400;
  const invoiceId = (reference, who = merchant) => keccak256(AbiCoder.defaultAbiCoder().encode(['address','bytes32'],[who.address,id(reference)]));
  async function issue(reference) {
    await (await ledger.issue(id(reference),amount,until)).wait();
    return invoiceId(reference);
  }
  await (await asset.mint(payer.address,amount*10n)).wait();
  return {raw,provider,merchant,payer,other,ledger,asset,amount,until,issue,invoiceId};
}

export async function captureReplay() {
  const {raw,merchant,payer,ledger,asset,amount,issue} = await localChain();
  try {
    const reference = 'STUDIO-104';
    const invoiceId = await issue(reference);
    await (await asset.approve(await ledger.getAddress(),amount)).wait();
    const receipt = await (await ledger.connect(payer).pay(invoiceId)).wait();
    const received = await asset.balanceOf(merchant.address);
    if (received !== amount || (await ledger.invoices(invoiceId)).payer !== payer.address) throw Error('Replay settlement mismatch.');
    return {environment:'local Ganache EVM',chainId:31337,reference,merchant:merchant.address,payer:payer.address,amount:formatUnits(amount,6),invoiceId,transactionHash:receipt.hash,received:formatUnits(received,6)};
  } finally { await raw.disconnect(); }
}
