import { AbiCoder, BrowserProvider, Contract, ContractFactory, JsonRpcProvider, ZeroAddress, formatUnits, getAddress, id, isHexString, keccak256, parseUnits } from 'ethers';
import { CHAIN, EXPLORER, RPC, TOKEN, TOKEN_ABI } from './network.js';
import sample from '../artifacts/replay.json';

const contract = __INVOICE_ARTIFACT__;
const $ = id => document.getElementById(id);
const rpc = new JsonRpcProvider(RPC, undefined, { batchMaxCount: 1 });
let registry = null, activeId = null, tab = 'issue', working = false;
const query = new URLSearchParams(location.search);
const message = text => { $('status').textContent = text; };
function details(element, entries) {
  element.replaceChildren();
  for (const [name, value] of entries) {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = name; dd.textContent = value; element.append(dt, dd);
  }
}
function choose(next) {
  tab = next;
  for (const key of ['issue','lookup','rehearse']) $(key).hidden = key !== tab;
  $('registry-panel').hidden = tab === 'rehearse';
  $('receipt').hidden = tab !== 'lookup' || !activeId;
  for (const button of document.querySelectorAll('[data-tab]')) button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
  message('');
}
function clearInvoice() {
  activeId = null;
  $('receipt').hidden = true; $('pay').hidden = true; $('tx').hidden = true;
}
function run(action) {
  return async event => {
    event?.preventDefault();
    if (working) return;
    working = true;
    const buttons = [...document.querySelectorAll('button')];
    buttons.forEach(b => b.disabled = true);
    message('Checking…');
    try { await action(); }
    catch (e) { message(e.shortMessage || e.reason || e.message || 'Request failed.'); }
    finally { working = false; buttons.forEach(b => b.disabled = false); }
  };
}
async function checkNetwork(provider) {
  if (Number((await provider.getNetwork()).chainId) !== CHAIN) throw Error('Switch to QDay Aevum Testnet, chain 44005.');
  const asset = new Contract(TOKEN, TOKEN_ABI, provider);
  if (await asset.decimals() !== 6n) throw Error('Token verification failed.');
}
async function signer() {
  const injected = window.ethereum;
  if (!injected) throw Error('Open this page with an EVM wallet to sign on Aevum, or choose View sample.');
  const hex = '0x' + CHAIN.toString(16);
  if (Number(await injected.request({method:'eth_chainId'})) !== CHAIN) {
    try { await injected.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]}); }
    catch(e) {
      if (Number(e.code) !== 4902) throw e;
      await injected.request({method:'wallet_addEthereumChain',params:[{chainId:hex,chainName:'QDay Aevum Testnet',nativeCurrency:{name:'Test QDAY',symbol:'tQDAY',decimals:18},rpcUrls:[RPC],blockExplorerUrls:[EXPLORER]}]});
      await injected.request({method:'wallet_switchEthereumChain',params:[{chainId:hex}]});
    }
  }
  await injected.request({method:'eth_requestAccounts'});
  const provider = new BrowserProvider(injected);
  await checkNetwork(provider);
  const wallet = await provider.getSigner();
  $('connect').textContent = wallet.address.slice(0,6) + '…' + wallet.address.slice(-4);
  return wallet;
}
async function book(provider = rpc) {
  const address = getAddress($('registry').value.trim());
  await checkNetwork(provider);
  if (keccak256(await provider.getCode(address)) !== contract.runtimeHash) throw Error('Registry source mismatch. Check the address with the merchant.');
  if (registry !== address) clearInvoice();
  registry = address;
  return new Contract(address,contract.abi,provider);
}
function invoiceLink(invoice) {
  const url = new URL(location.href);
  url.search = ''; url.hash = '';
  url.searchParams.set('registry', registry); url.searchParams.set('invoice',invoice);
  return url.href;
}
async function lookup() {
  clearInvoice();
  const inv = $('invoice-id').value.trim();
  if (!isHexString(inv, 32)) throw Error('Enter the full 32-byte invoice ID.');
  const ledger = await book();
  const item = await ledger.invoices(inv);
  if (item.merchant === ZeroAddress) throw Error('Invoice was not found in this registry.');
  const time = (await rpc.getBlock('latest')).timestamp;
  const paid = item.payer !== ZeroAddress;
  const expired = Number(item.expiresAt) <= time;
  const status = paid ? 'Paid' : expired ? 'Expired' : 'Awaiting payment';
  activeId = inv;
  $('receipt').hidden = false; $('badge').textContent = status;
  details($('receipt-data'), [
    ['Amount',formatUnits(item.amount,6)+' tUSD8'],['Merchant',item.merchant],['Invoice ID',inv],['Expires',new Date(Number(item.expiresAt)*1000).toISOString()],
    ...(paid ? [['Payer',item.payer],['Block',String(item.paidBlock)]] : [])
  ]);
  $('pay').hidden = paid || expired;
  history.replaceState(null,'',invoiceLink(inv));
  if (paid) {
    const height = Number(item.paidBlock);
    const events = await ledger.queryFilter(ledger.filters.Settled(inv,item.merchant,item.payer),height,height);
    if (events.length === 1 && events[0].args.amount === item.amount) {
      $('tx').href = EXPLORER + '/tx/' + events[0].transactionHash; $('tx').hidden = false;
    }
  }
  message(paid ? 'Confirmed by the Aevum registry.' : 'Loaded from Aevum Testnet.');
}
for (const button of document.querySelectorAll('[data-tab]')) button.onclick = () => choose(button.dataset.tab);
$('connect').onclick = run(async () => { await signer(); message('Wallet connected to Aevum.'); });
$('registry').oninput = () => { registry = null; clearInvoice(); };
$('inspect').onclick = run(async () => {
  await checkNetwork(rpc);
  const block = await rpc.getBlockNumber();
  message('Aevum Testnet · chain ' + CHAIN + ' · block ' + block.toLocaleString() + '\nOfficial tUSD8 bytecode responds with 6 decimals.');
});
$('attach').onclick = run(async () => { await book(); message('Registry bytecode verified.'); });
$('deploy').onclick = run(async () => {
  const wallet = await signer();
  message('Review the registry deployment in your wallet. Testnet tQDAY covers gas.');
  const deployment = await new ContractFactory(contract.abi, contract.bytecode, wallet).deploy();
  const tx = deployment.deploymentTransaction();
  message('Waiting for deployment ' + tx.hash);
  const receipt = await tx.wait(1);
  if (!receipt?.contractAddress) throw Error('The deployment receipt has no contract address.');
  $('registry').value = receipt.contractAddress;
  await book();
  const url = new URL(location.href); url.search=''; url.searchParams.set('registry',registry); history.replaceState(null,'',url.href);
  message('Registry deployed and verified. Save its address to reuse it.');
});
$('issue-form').onsubmit = run(async () => {
  const ref = $('reference').value.trim();
  if (!ref) throw Error('Enter an invoice reference.');
  const value = $('amount').value.trim();
  if (!/^\d+(?:\.\d{1,6})?$/.test(value)) throw Error('Enter a positive amount with up to six decimals.');
  const amount = parseUnits(value,6);
  if (amount <= 0n || amount >= 2n ** 128n) throw Error('Amount outside the supported range.');
  const wallet = await signer(), ledger = (await book(wallet.provider)).connect(wallet);
  const refHash = id(ref);
  const inv = keccak256(AbiCoder.defaultAbiCoder().encode(['address','bytes32'],[wallet.address,refHash]));
  const now = (await wallet.provider.getBlock('latest')).timestamp;
  message('Review invoice creation in your wallet.');
  const tx = await ledger.issue(refHash,amount,now+Number($('days').value)*86400);
  message('Waiting for invoice transaction ' + tx.hash);
  await tx.wait(1);
  $('invoice-id').value = inv;
  choose('lookup');
  await lookup();
});
$('lookup-form').onsubmit = run(lookup);
$('pay').onclick = run(async () => {
  if (!activeId) throw Error('Load an invoice first.');
  const selected = activeId;
  const wallet = await signer(), ledger = (await book(wallet.provider)).connect(wallet);
  if (activeId !== selected) throw Error('The registry changed. Load the invoice again.');
  const item = await ledger.invoices(selected), asset = new Contract(TOKEN,TOKEN_ABI,wallet);
  if (item.payer !== ZeroAddress || item.merchant === ZeroAddress) { await lookup(); return; }
  if ((await wallet.provider.getBlock('latest')).timestamp >= item.expiresAt) { await lookup(); return; }
  if (item.merchant === wallet.address) throw Error('Connect a different wallet to pay this merchant.');
  if (await asset.balanceOf(wallet.address) < item.amount) throw Error('Insufficient test tUSD8. Claim funds from the QDay faucet.');
  if (await asset.allowance(wallet.address,registry) !== item.amount) {
    message('Review an allowance of exactly ' + formatUnits(item.amount,6) + ' tUSD8.');
    const approval = await asset.approve(registry,item.amount);
    await approval.wait(1);
  }
  message('Review payment to ' + item.merchant + ' in your wallet.');
  const tx = await ledger.pay(selected);
  message('Waiting for payment ' + tx.hash);
  await tx.wait(1);
  await lookup();
});
$('copy').onclick = run(async () => { await navigator.clipboard.writeText(invoiceLink(activeId)); message('Invoice link copied.'); });
window.ethereum?.on?.('accountsChanged', () => { $('connect').textContent = 'Connect wallet'; });
window.ethereum?.on?.('chainChanged', () => { $('connect').textContent = 'Connect wallet'; });
details($('sample-data'), [['Reference',sample.reference],['Amount',sample.amount+' tUSD8'],['Merchant',sample.merchant],['Payer',sample.payer],['Invoice ID',sample.invoiceId],['Settlement tx (local)',sample.transactionHash],['Merchant received',sample.received+' tUSD8']]);
if (query.has('registry')) $('registry').value = query.get('registry');
if (query.has('invoice')) { $('invoice-id').value = query.get('invoice'); choose('lookup'); run(lookup)(); }
