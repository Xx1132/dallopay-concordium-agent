// Settlement quote: what a Concordium invoice is worth in USD right now, and how much SOL that is.
// Prices are read from several public market APIs at settlement time; the median of the sources that
// answer is used and every source price is written into the signed receipt. USDT pairs are taken as USD.
// The tokens on both sides are test tokens with no value: the quote makes the amounts market-equivalent.
import { HttpError } from './util.js'

const S = 10n ** 12n // fixed-point scale for prices
const scaled = v => { const [i, f = ''] = String(v).split('.'); return BigInt(i + f.padEnd(12, '0').slice(0, 12)) }
const unscaled = n => { const s = n.toString().padStart(13, '0'); return (s.slice(0, -12) + '.' + s.slice(-12)).replace(/\.?0+$/, '') || '0' }

export const QUOTE_SOURCES = Object.freeze({
  CCD: [
    ['coingecko', 'https://api.coingecko.com/api/v3/simple/price?ids=concordium&vs_currencies=usd', j => j.concordium?.usd],
    ['kucoin', 'https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=CCD-USDT', j => j.data?.price],
    ['gate', 'https://api.gateio.ws/api/v4/spot/tickers?currency_pair=CCD_USDT', j => j[0]?.last],
    ['mexc', 'https://api.mexc.com/api/v3/ticker/price?symbol=CCDUSDT', j => j.price]
  ],
  SOL: [
    ['kraken', 'https://api.kraken.com/0/public/Ticker?pair=SOLUSD', j => Object.values(j.result ?? {})[0]?.c?.[0]],
    ['kucoin', 'https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=SOL-USDT', j => j.data?.price],
    ['coingecko', 'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', j => j.solana?.usd]
  ],
  EUR: [
    ['kraken', 'https://api.kraken.com/0/public/Ticker?pair=EURUSD', j => Object.values(j.result ?? {})[0]?.c?.[0]],
    ['coinbase', 'https://api.coinbase.com/v2/exchange-rates?currency=EUR', j => j.data?.rates?.USD]
  ]
})

async function price(symbol, fetchImpl) {
  const answers = await Promise.all(QUOTE_SOURCES[symbol].map(async ([source, url, pick]) => {
    try {
      const r = await fetchImpl(url, {headers: {accept: 'application/json'}, signal: AbortSignal.timeout(6000)})
      const v = pick(await r.json())
      const n = Number(v)
      return r.ok && Number.isFinite(n) && n > 0 ? {source, usd: String(v)} : null
    } catch { return null }
  }))
  const got = answers.filter(Boolean).sort((a, b) => Number(a.usd) - Number(b.usd))
  if (!got.length) throw new HttpError(503, 'quote_unavailable', `No market source answered for ${symbol}/USD; nothing was settled`)
  const median = got[Math.floor((got.length - 1) / 2)]
  return {symbol, usd: median.usd, medianOf: got.length, sources: got}
}

/**
 * @param invoice {asset, amount (smallest unit), decimals}
 * @returns the invoice's USD value in micro-USD, and that value in lamports, with every rate used
 */
export async function settlementQuote(invoice, {fetchImpl = (...a) => fetch(...a)} = {}) {
  const base = invoice.asset === 'CCD' ? 'CCD' : invoice.asset === 'EUDemo' ? 'EUR' : null
  if (!base) throw new HttpError(400, 'quote_unsupported_asset', `No settlement quote for ${invoice.asset}`)
  const [from, sol] = await Promise.all([price(base, fetchImpl), price('SOL', fetchImpl)])
  const units = BigInt(invoice.amount), unit = 10n ** BigInt(invoice.decimals)
  const microUsd = units * scaled(from.usd) * 1_000_000n / (unit * S)          // USD value, 6 decimals
  const lamports = units * scaled(from.usd) * 1_000_000_000n / (unit * scaled(sol.usd))
  return {
    at: new Date().toISOString(), invoiceAsset: invoice.asset, invoiceAmount: invoice.amount,
    usdValue: unscaled(units * scaled(from.usd) / unit), microUsd: microUsd.toString(), lamports: lamports.toString(),
    rates: {[base + '/USD']: from, 'SOL/USD': sol},
    assumptions: [invoice.asset === 'EUDemo' ? 'EUDemo (Concordium’s testnet demo PLT) is taken as 1 EUR' : null, 'USDT pairs are taken as USD', 'median of the sources that answered; all tokens involved are test tokens with no value'].filter(Boolean)
  }
}

// DalloPay's production catalog (dallopay.com public API): each leg names the production asset it stands for.
export const DALLOPAY_CATALOG = 'https://dallopay.com/api/v1/assets?operation=transfer'
export async function dallopayAssets(ids, {fetchImpl = (...a) => fetch(...a)} = {}) {
  try {
    const r = await fetchImpl(DALLOPAY_CATALOG, {headers: {accept: 'application/json'}, signal: AbortSignal.timeout(8000)})
    const j = await r.json()
    const found = Object.fromEntries(ids.map(id => [id, (j.data?.assets ?? []).find(a => a.assetId === id) ?? null]))
    return {catalog: DALLOPAY_CATALOG, apiVersion: j.apiVersion ?? null, readAt: new Date().toISOString(),
      assets: Object.fromEntries(Object.entries(found).map(([id, a]) => [id, a && {assetId: a.assetId, symbol: a.symbol, networkId: a.networkId, family: a.family, decimals: a.decimals, available: a.available}]))}
  } catch (error) { return {catalog: DALLOPAY_CATALOG, error: error.message.slice(0, 120), assets: {}} }
}
