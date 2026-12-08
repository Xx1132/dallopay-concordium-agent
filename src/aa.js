// ERC-4337 (EntryPoint v0.6) on Base Sepolia, built by hand: DalloPay's settlement treasury is a
// SimpleAccount owned by the treasury key, and Base's public testnet paymaster sponsors its gas, so a
// settlement is a real Base Sepolia transaction even though the treasury holds no ETH.
// Each settlement calls DalloTestSettlementDollar.settle(merchant, amount, memo): the token (tDUSD, a
// test token with no value) is created for the merchant's CIS-8-bound address, once per memo.
import { keccak_256 } from '@noble/hashes/sha3.js'
import { fromHex, toHex } from './util.js'
import { personalSign } from './cis8.js'
import { BASE_SEPOLIA } from './evm.js'

export const AA = Object.freeze({
  entryPoint: '0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789',      // EntryPoint v0.6
  accountFactory: '0x9406Cc6185a346906296840746125a0E44976454',   // eth-infinitism SimpleAccountFactory v0.6
  deployer: '0x4e59b44847b379578588920cA78FbF26c0B4956C',         // deterministic deployment proxy (CREATE2)
  paymaster: 'https://paymaster.base.org',                        // Base's public Sepolia paymaster, no key
  bundlers: ['https://public.pimlico.io/v2/84532/rpc', 'https://api.candide.dev/public/v3/base-sepolia'], // public bundlers, no key
  tokenSalt: '0x' + '00'.repeat(31) + '01'
})
// keccak256("Settlement(address,bytes32,uint256,string)")
export const SETTLEMENT_TOPIC = '0x' + toHex(keccak_256(new TextEncoder().encode('Settlement(address,bytes32,uint256,string)')))

const strip = h => String(h).replace(/^0x/, '').toLowerCase()
const word = v => typeof v === 'string' ? strip(v).padStart(64, '0') : BigInt(v).toString(16).padStart(64, '0')
const selector = sig => toHex(keccak_256(new TextEncoder().encode(sig))).slice(0, 8)
const bytesArg = hex => { const h = strip(hex); return word(h.length / 2) + h.padEnd(Math.ceil(h.length / 64) * 64, '0') }
const hex = n => '0x' + BigInt(n).toString(16)
const keccakHex = h => toHex(keccak_256(fromHex(strip(h))))

export const encode = {
  createAccount: (owner, salt = 0n) => '0x' + selector('createAccount(address,uint256)') + word(owner) + word(salt),
  getAddress: (owner, salt = 0n) => '0x' + selector('getAddress(address,uint256)') + word(owner) + word(salt),
  getNonce: (sender, key = 0n) => '0x' + selector('getNonce(address,uint192)') + word(sender) + word(key),
  execute: (dest, value, data) => '0x' + selector('execute(address,uint256,bytes)') + word(dest) + word(value) + word(96) + bytesArg(data),
  settle: (merchant, amount, memo) => '0x' + selector('settle(address,uint256,string)') + word(merchant) + word(amount) + word(96) + bytesArg(toHex(new TextEncoder().encode(memo))),
  settled: memo => '0x' + selector('settled(bytes32)') + toHex(keccak_256(new TextEncoder().encode(memo))),
  balanceOf: a => '0x' + selector('balanceOf(address)') + word(a),
  treasury: () => '0x' + selector('treasury()')
}

/** CREATE2 address of the token deployed through the deterministic deployment proxy. */
export function tokenAddress(creationCode, treasuryAccount, salt = AA.tokenSalt) {
  const init = strip(creationCode) + word(treasuryAccount)
  return '0x' + keccakHex('ff' + strip(AA.deployer) + strip(salt) + keccakHex(init)).slice(24)
}
export const tokenDeployCall = (creationCode, treasuryAccount, salt = AA.tokenSalt) => '0x' + strip(salt) + strip(creationCode) + word(treasuryAccount)

/** EntryPoint v0.6 userOpHash. */
export function userOpHash(op, chainId = BASE_SEPOLIA.chainId) {
  const packed = word(op.sender) + word(op.nonce) + keccakHex(op.initCode) + keccakHex(op.callData) + word(op.callGasLimit) + word(op.verificationGasLimit) +
    word(op.preVerificationGas) + word(op.maxFeePerGas) + word(op.maxPriorityFeePerGas) + keccakHex(op.paymasterAndData)
  return '0x' + keccakHex(keccakHex(packed) + word(AA.entryPoint) + word(chainId))
}
/** SimpleAccount checks an EIP-191 signature of the userOpHash by its owner. */
export const signUserOp = (op, secret) => '0x' + toHex(personalSign(fromHex(strip(userOpHash(op))), toHex(secret)))

// A well-formed signature for gas estimation and paymaster simulation (never valid for the owner).
const DUMMY_SIGNATURE = '0xfffffffffffffffffffffffffffffff0000000000000000000000000000000007aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1c'

export function createAa({evm, bundlers = AA.bundlers, paymaster = AA.paymaster, fetchImpl = (...a) => fetch(...a)} = {}) {
  let id = 0
  async function rpc(url, method, params) {
    const r = await fetchImpl(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({jsonrpc: '2.0', id: ++id, method, params}), signal: AbortSignal.timeout(30000)})
    const body = await r.json()
    if (body.error) throw Error(`${method} (${new URL(url).host}): ${body.error.message}`)
    return body.result
  }
  const call = (to, data) => evm.call('eth_call', [{to, data}, 'latest'])
  const aa = {
    rpc,
    accountAddress: async owner => '0x' + strip(await call(AA.accountFactory, encode.getAddress(owner))).slice(24),
    deployed: async address => (await evm.call('eth_getCode', [address, 'latest'])).length > 2,
    isSettled: async (token, memo) => BigInt(await call(token, encode.settled(memo))) === 1n,
    balanceOf: async (token, a) => BigInt(await call(token, encode.balanceOf(a))).toString(),
    tokenTreasury: async token => '0x' + strip(await call(token, encode.treasury())).slice(24),

    /** Build, sponsor, sign and submit one user operation from the treasury account; wait for its receipt. */
    async send({ownerSecret, owner, sender, callData, timeoutMs = 90000}) {
      const [nonce, fees, live] = await Promise.all([call(AA.entryPoint, encode.getNonce(sender)), evm.fees(), aa.deployed(sender)])
      const chain = hex(BASE_SEPOLIA.chainId)
      let last
      for (const bundler of bundlers) {
        try {
          // Pimlico's bundler asks for its own gas price; others take the node's.
          let price = {maxFeePerGas: hex(fees.maxFeePerGas * 2n), maxPriorityFeePerGas: hex(fees.maxPriorityFeePerGas * 2n)}
          if (bundler.includes('pimlico')) { const p = await rpc(bundler, 'pimlico_getUserOperationGasPrice', []); price = {maxFeePerGas: p.fast.maxFeePerGas, maxPriorityFeePerGas: p.fast.maxPriorityFeePerGas} }
          const op = {sender, nonce: hex(BigInt(nonce)), initCode: live ? '0x' : AA.accountFactory + strip(encode.createAccount(owner)), callData,
            callGasLimit: hex(live ? 300_000n : 2_500_000n), verificationGasLimit: hex(live ? 300_000n : 800_000n), preVerificationGas: hex(300_000n), ...price, paymasterAndData: '0x', signature: DUMMY_SIGNATURE}
          op.paymasterAndData = await rpc(paymaster, 'eth_paymasterAndDataForEstimateGas', [op, AA.entryPoint, chain])
          const est = await rpc(bundler, 'eth_estimateUserOperationGas', [op, AA.entryPoint])
          Object.assign(op, {callGasLimit: hex(BigInt(est.callGasLimit) * 13n / 10n), verificationGasLimit: hex(BigInt(est.verificationGasLimit ?? est.verificationGas) * 13n / 10n), preVerificationGas: hex(BigInt(est.preVerificationGas) * 12n / 10n)})
          op.paymasterAndData = await rpc(paymaster, 'eth_paymasterAndDataForUserOperation', [op, AA.entryPoint, chain])
          if (!op.paymasterAndData || op.paymasterAndData === '0x') throw Error('the paymaster did not sponsor this operation')
          op.signature = signUserOp(op, ownerSecret)
          const hash = await rpc(bundler, 'eth_sendUserOperation', [op, AA.entryPoint])
          const until = Date.now() + timeoutMs
          for (;;) {
            const r = await rpc(bundler, 'eth_getUserOperationReceipt', [hash]).catch(() => null)
            if (r) return {userOpHash: hash, success: r.success === true, txHash: r.receipt?.transactionHash ?? null, block: r.receipt?.blockNumber ? Number(r.receipt.blockNumber) : null,
              paymaster: '0x' + strip(op.paymasterAndData).slice(0, 40), bundler: new URL(bundler).host, reason: r.reason ?? null}
            if (Date.now() > until) return {userOpHash: hash, success: null, txHash: null, bundler: new URL(bundler).host}
            await new Promise(res => setTimeout(res, 2500))
          }
        } catch (e) { last = e }
      }
      throw last
    },

    /** Read a settlement back from the chain: the token's Settlement event in that transaction. */
    async readSettlement(txHash, token) {
      const r = await evm.call('eth_getTransactionReceipt', [txHash])
      if (!r) return null
      const log = (r.logs ?? []).find(l => l.address.toLowerCase() === token.toLowerCase() && l.topics[0] === SETTLEMENT_TOPIC)
      if (!log) return {success: r.status === '0x1', block: Number(r.blockNumber), event: false}
      const data = strip(log.data), len = parseInt(data.slice(128, 192), 16)
      return {success: r.status === '0x1', block: Number(r.blockNumber), event: true, merchant: '0x' + log.topics[1].slice(26), memoHash: log.topics[2],
        amount: BigInt('0x' + data.slice(0, 64)).toString(), memo: new TextDecoder().decode(fromHex(data.slice(192, 192 + len * 2)))}
    }
  }
  return aa
}
