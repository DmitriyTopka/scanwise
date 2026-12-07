import test from 'node:test'
import assert from 'node:assert/strict'
import { buildQuote, liquidityVerdict, parseQuoteQuery } from '../lib/quote.mjs'

const P = (o) => new URLSearchParams(o)

test('parse: defaults to SOL, rejects junk', () => {
  assert.deepEqual(parseQuoteQuery(P({})), { mint: 'SOL', amount: null })
  assert.ok(parseQuoteQuery(P({ mint: 'not-a-mint!' })).error)
  assert.ok(parseQuoteQuery(P({ amount: '1e9' })).error)
  assert.ok(parseQuoteQuery(P({ amount: '-1' })).error)
  assert.equal(parseQuoteQuery(P({ amount: '0.25' })).amount, 0.25)
})

test('verdict: share of deepest pool', () => {
  assert.equal(liquidityVerdict(0, 10).level, 'none')
  assert.equal(liquidityVerdict(1_000_000, 100).level, 'deep')
  assert.equal(liquidityVerdict(1_000_000, 30_000).level, 'thin')
  assert.equal(liquidityVerdict(1_000_000, 200_000).level, 'danger')
  assert.equal(liquidityVerdict(5_000, 10).level, 'thin')
})

const fake = (map) => async (path) => {
  for (const [k, v] of Object.entries(map).sort((a, b) => b[0].length - a[0].length)) if (path.startsWith(k)) return v
  return null
}
const fx = { solana: { usd: 50, uah: 2000 } }

test('SOL: priced from /simple/price, value in UAH and USD', async () => {
  const { status, body } = await buildQuote({ mint: 'SOL', amount: 0.5 }, fake({
    '/simple/price': fx,
    '/onchain/networks/solana/tokens/So11111111111111111111111111111111111111112/pools': { data: [{ attributes: { name: 'SOL / USDC', reserve_in_usd: '20000000' }, relationships: { dex: { data: { id: 'raydium' } } } }] },
    '/onchain/networks/solana/tokens/So111': { data: { attributes: { total_reserve_in_usd: '9000000' } } },
  }))
  assert.equal(status, 200)
  assert.equal(body.value.usd, 25)
  assert.equal(body.value.uah, 1000)
  assert.equal(body.attribution, 'Data by CoinGecko API')
})

test('devnet USDC is priced as mainnet USDC and flagged', async () => {
  const { body } = await buildQuote({ mint: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU', amount: 10 }, fake({
    '/simple/price': fx,
    '/simple/token_price': { EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { usd: 1, uah: 40 } },
    '/onchain/networks/solana/tokens/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/pools': {
      data: [{ attributes: { name: 'USDC / SOL', reserve_in_usd: '5000000', volume_usd: { h24: '9000000' } }, relationships: { dex: { data: { id: 'orca' } } } }],
    },
    '/onchain/networks/solana/tokens/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': {
      data: { attributes: { symbol: 'USDC', name: 'USD Coin', decimals: 6, price_usd: '1' } },
    },
  }))
  assert.equal(body.devnetTwin, true)
  assert.equal(body.value.uah, 400)
  assert.equal(body.liquidity.verdict.level, 'deep')
})

test('long-tail token without aggregated price: UAH via SOL cross rate', async () => {
  const { body } = await buildQuote({ mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', amount: 1000 }, fake({
    '/simple/price': fx,
    '/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/pools': { data: [] },
    '/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263': {
      data: { attributes: { symbol: 'X', name: 'X', decimals: 5, price_usd: '0.01' } },
    },
  }))
  assert.equal(body.price.uah, 0.4)
  assert.equal(body.liquidity.verdict.level, 'none')
})

test('unknown token: 404', async () => {
  const { status } = await buildQuote({ mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', amount: 1 }, fake({ '/simple/price': fx }))
  assert.equal(status, 404)
})

test('inflated pools with no trading are not counted as depth', async () => {
  const pool = (name, r, v) => ({ attributes: { name, reserve_in_usd: String(r), volume_usd: { h24: String(v) } }, relationships: { dex: { data: { id: 'x' } } } })
  const { body } = await buildQuote({ mint: 'SOL', amount: 1 }, fake({
    '/simple/price': fx,
    '/onchain/networks/solana/tokens/So11111111111111111111111111111111111111112/pools': {
      data: [pool('MONERO / SOL', 1_800_000_000, 3_000_000), pool('SOL / USDC', 13_000_000, 200_000_000)],
    },
  }))
  assert.equal(body.liquidity.topPools[0].name, 'SOL / USDC')
  assert.equal(body.liquidity.hiddenPools.count, 1)
  assert.equal(body.liquidity.hiddenPools.example, 'MONERO / SOL')
  assert.equal(body.liquidity.credibleReserveUsd, 13_000_000)
})

test('pools with high turnover but few trades are not counted (wash trading)', async () => {
  const pool = (name, r, v, n) => ({ attributes: { name, reserve_in_usd: String(r), volume_usd: { h24: String(v) }, transactions: { h24: { buys: n, sells: n } } }, relationships: { dex: { data: { id: 'x' } } } })
  const { body } = await buildQuote({ mint: 'SOL', amount: 1 }, fake({
    '/simple/price': fx,
    '/onchain/networks/solana/tokens/So11111111111111111111111111111111111111112/pools': {
      data: [pool('MONERO / SOL', 1_800_000_000, 3_000_000, 100), pool('QRL / SOL', 14_600_000, 1_240_000, 52), pool('SOL / USDC', 13_000_000, 200_000_000, 45_000)],
    },
    '/onchain/networks/solana/tokens/So111': { data: { attributes: {} } },
  }))
  assert.equal(body.liquidity.topPools[0].name, 'SOL / USDC')
  assert.equal(body.liquidity.hiddenPools.count, 2)
  assert.equal(body.liquidity.biggestPool.name, 'MONERO / SOL')
  assert.equal(body.liquidity.biggestPool.credible, false)
})

test('small honest pool with few trades still counts', async () => {
  const pool = (name, r, v, n) => ({ attributes: { name, reserve_in_usd: String(r), volume_usd: { h24: String(v) }, transactions: { h24: { buys: n, sells: n } } }, relationships: { dex: { data: { id: 'x' } } } })
  const { body } = await buildQuote({ mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', amount: 10 }, fake({
    '/simple/price': fx,
    '/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/pools': { data: [pool('X / SOL', 50_000, 25_000, 100)] },
    '/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263': { data: { attributes: { symbol: 'X', name: 'X', decimals: 5, price_usd: '0.01' } } },
  }))
  assert.equal(body.liquidity.hiddenPools.count, 0)
  assert.notEqual(body.liquidity.verdict.level, 'none')
})
