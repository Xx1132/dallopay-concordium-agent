import { CHAIN, RPC, TOKEN } from '../web/network.js';
const request = async (method, params) => {
  // Node's native fetch can use HTTPS_PROXY with --use-env-proxy on supported versions.
  const response = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('RPC HTTP ' + response.status);
  const {result,error} = await response.json();
  if (error) throw Error(error.message);
  return result;
};
const block = await request('eth_blockNumber', []);
const [chain, code, decimals] = await Promise.all([
  request('eth_chainId', []), request('eth_getCode', [TOKEN,block]),
  request('eth_call', [{to:TOKEN,data:'0x313ce567'},block])
]);
if (parseInt(chain,16) !== CHAIN || code === '0x' || BigInt(decimals) !== 6n) throw Error('Network or asset mismatch.');
console.log(JSON.stringify({rpc:RPC,chainId:CHAIN,blockNumber:parseInt(block,16),token:TOKEN,decimals:6,checkedAt:new Date().toISOString()},null,2));
