// Quote for one Solana Pay request: token price in USD and UAH, value of the
// payment, and how deep the token's pools are. All market data comes from the
// CoinGecko API. The API key stays on this server; the app never sees it.

export const NATIVE_SOL = 'SOL'
export const WSOL_MINT = 'So11111111111111111111111111111111111111112'

// Devnet tokens have no market. We price them as their mainnet twin and say so.
export const DEVNET_TWINS = {
  // Circle devnet USDC -> mainnet USDC
  '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function parseQuoteQuery(searchParams) {
  const mint = (searchParams.get('mint') || NATIVE_SOL).trim()
  const amountRaw = (searchParams.get('amount') || '').trim()
  if (mint !== NATIVE_SOL && !BASE58.test(mint)) return { error: 'mint must be SOL or a base58 address' }
  let amount = null
  if (amountRaw !== '') {
    if (!/^\d+(\.\d+)?$/.test(amountRaw) || amountRaw.length > 30) return { error: 'amount must be a plain decimal' }
    amount = Number(amountRaw)
  }
  return { mint, amount }
}

// A payment is "thin" when it moves the deepest pool by a noticeable share.
// 2% of pool reserve is where slippage starts to hurt a buyer who has to
// acquire the token first, or a seller who has to cash it out.
export function liquidityVerdict(topPoolUsd, paymentUsd) {
  if (!topPoolUsd || topPoolUsd <= 0) return { level: 'none', share: null }
  if (paymentUsd == null) return { level: topPoolUsd < 10000 ? 'thin' : 'deep', share: null }
  const share = paymentUsd / topPoolUsd
  let level = 'deep'
  if (topPoolUsd < 10000 || share > 0.02) level = 'thin'
  if (share > 0.1) level = 'danger'
  return { level, share }
}

// A pool whose reserve barely trades is not real depth. On 05.12 the top
// "SOL" pools by reserve were MONERO / SOL pairs with 1.8B USD reserve and
// 0.2% daily turnover, while real SOL / USDC pools turned over 10x a day.
// Below 1% turnover per day we do not count the pool.
export const MIN_DAILY_TURNOVER = 0.01
// Turnover alone can be faked by trading with yourself. On 07.12 QRL / SOL
// showed 14.6M USD reserve and 8% turnover from only 105 trades a day, while
// real SOL / USDC pools had 18 000 to 90 000 trades. Painting a pool only pays
// off when it is big, so pools over 1M USD reserve need 500 trades a day too.
// Small honest pools are judged by turnover alone. Unknown count never blocks.
export const MIN_DAILY_TRADES = 500
export const TRADES_CHECK_FROM_USD = 1_000_000
export function isCrediblePool(reserveUsd, volume24hUsd, trades24h = null) {
  if (!reserveUsd || reserveUsd <= 0) return false
  if (trades24h != null && reserveUsd >= TRADES_CHECK_FROM_USD && trades24h < MIN_DAILY_TRADES) return false
  return (volume24hUsd || 0) / reserveUsd >= MIN_DAILY_TURNOVER
}

const num = (v) => (v == null || v === '' ? null : Number(v))

export async function buildQuote({ mint, amount }, get) {
  const isSol = mint === NATIVE_SOL
  const twin = DEVNET_TWINS[mint]
  const marketMint = isSol ? WSOL_MINT : twin || mint

  const [fx, tokenResp, poolsResp] = await Promise.all([
    get('/simple/price?ids=solana&vs_currencies=usd,uah'),
    get(`/onchain/networks/solana/tokens/${marketMint}`),
    get(`/onchain/networks/solana/tokens/${marketMint}/pools?page=1`),
  ])

  const solUsd = fx?.solana?.usd
  const solUah = fx?.solana?.uah
  const uahPerUsd = solUsd && solUah ? solUah / solUsd : null

  const t = tokenResp?.data?.attributes
  if (!t && !isSol) return { status: 404, body: { error: 'CoinGecko has no onchain data for this token' } }

  let priceUsd = isSol ? solUsd : num(t?.price_usd)
  let priceUah = isSol ? solUah : null
  let priceSource = isSol ? '/simple/price' : '/onchain/networks/solana/tokens/{address}'
  if (!isSol) {
    // Listed coins also have an aggregated price; prefer it when present.
    const agg = await get(`/simple/token_price/solana?contract_addresses=${marketMint}&vs_currencies=usd,uah`)
    const row = agg?.[marketMint] || agg?.[marketMint.toLowerCase()]
    if (row?.usd != null) {
      priceUsd = row.usd
      priceUah = row.uah ?? null
      priceSource = '/simple/token_price/solana'
    }
  }
  if (priceUah == null && priceUsd != null && uahPerUsd) priceUah = priceUsd * uahPerUsd

  const pools = (poolsResp?.data || []).map((p) => {
    const reserveUsd = num(p.attributes?.reserve_in_usd)
    const volume24hUsd = num(p.attributes?.volume_usd?.h24)
    const tx = p.attributes?.transactions?.h24
    const trades24h = tx && (tx.buys != null || tx.sells != null) ? (tx.buys || 0) + (tx.sells || 0) : null
    return {
      name: p.attributes?.name,
      dex: p.relationships?.dex?.data?.id,
      reserveUsd,
      volume24hUsd,
      trades24h,
      createdAt: p.attributes?.pool_created_at || null,
      credible: isCrediblePool(reserveUsd, volume24hUsd, trades24h),
    }
  })
  const credible = pools.filter((p) => p.credible).sort((a, b) => (b.reserveUsd || 0) - (a.reserveUsd || 0))
  const topPools = credible.slice(0, 3)
  const topPoolUsd = topPools[0]?.reserveUsd || 0
  const hidden = pools.filter((p) => !p.credible)
  // What a naive scanner would show: the largest pool by reported reserve.
  const biggest = [...pools].sort((a, b) => (b.reserveUsd || 0) - (a.reserveUsd || 0))[0] || null

  const valueUsd = amount != null && priceUsd != null ? amount * priceUsd : null
  const valueUah = amount != null && priceUah != null ? amount * priceUah : null

  return {
    status: 200,
    body: {
      mint,
      marketMint,
      devnetTwin: Boolean(twin),
      token: {
        symbol: isSol ? 'SOL' : t?.symbol,
        name: isSol ? 'Solana' : t?.name,
        decimals: isSol ? 9 : t?.decimals,
        image: isSol ? null : t?.image_url || null,
      },
      price: { usd: priceUsd, uah: priceUah, source: priceSource },
      amount,
      value: { usd: valueUsd, uah: valueUah },
      liquidity: {
        credibleReserveUsd: credible.reduce((sum, p) => sum + (p.reserveUsd || 0), 0),
        reportedReserveUsd: num(t?.total_reserve_in_usd),
        poolsChecked: pools.length,
        topPools,
        biggestPool: biggest,
        hiddenPools: {
          count: hidden.length,
          reserveUsd: hidden.reduce((sum, p) => sum + (p.reserveUsd || 0), 0),
          example: hidden.sort((a, b) => (b.reserveUsd || 0) - (a.reserveUsd || 0))[0]?.name || null,
        },
        verdict: liquidityVerdict(topPoolUsd, valueUsd),
      },
      attribution: 'Data by CoinGecko API',
      fetchedAt: new Date().toISOString(),
    },
  }
}

// Small in-memory cache so a burst of scans does not burn the API quota.
const cache = new Map()
export function makeGetter({ apiKey, fetchImpl = fetch, ttlMs = 30000, now = () => Date.now() }) {
  return async function get(path) {
    const hit = cache.get(path)
    if (hit && now() - hit.at < ttlMs) return hit.data
    const res = await fetchImpl('https://pro-api.coingecko.com/api/v3' + path, {
      headers: { 'x-cg-pro-api-key': apiKey, accept: 'application/json' },
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`CoinGecko ${res.status} on ${path.split('?')[0]}`)
    const data = await res.json()
    cache.set(path, { at: now(), data })
    return data
  }
}
