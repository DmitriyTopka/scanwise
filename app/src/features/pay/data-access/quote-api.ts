// Talks to our own proxy, never to CoinGecko directly: the API key stays on the server.
import { useQuery } from '@tanstack/react-query'

export const QUOTE_API_URL = (process.env.EXPO_PUBLIC_QUOTE_API_URL || 'https://scanwise-proxy.vercel.app').replace(/\/$/, '')

export interface QuotePool {
  name: string
  dex: string
  reserveUsd: number | null
  volume24hUsd: number | null
  trades24h?: number | null
  createdAt: string | null
  credible?: boolean
}

export interface Quote {
  mint: string
  marketMint: string
  devnetTwin: boolean
  token: { symbol: string; name: string; decimals: number; image: string | null }
  price: { usd: number | null; uah: number | null; source: string }
  amount: number | null
  value: { usd: number | null; uah: number | null }
  liquidity: {
    credibleReserveUsd: number
    reportedReserveUsd: number | null
    poolsChecked: number
    topPools: QuotePool[]
    // Largest pool by reported reserve, credible or not: what a naive scanner shows.
    biggestPool?: QuotePool | null
    hiddenPools: { count: number; reserveUsd: number; example: string | null }
    verdict: { level: 'deep' | 'thin' | 'danger' | 'none'; share: number | null }
  }
  attribution: string
  fetchedAt: string
}

export async function fetchQuote(mint: string, amount: string | null): Promise<Quote> {
  const params = new URLSearchParams({ mint })
  if (amount) params.set('amount', amount)
  const res = await fetch(`${QUOTE_API_URL}/api/quote?${params}`)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Price service answered ${res.status}`)
  return body as Quote
}

export function useQuote(mint: string | null, amount: string | null) {
  return useQuery({
    enabled: Boolean(mint),
    queryFn: () => fetchQuote(mint as string, amount),
    queryKey: ['quote', mint, amount],
    refetchInterval: 30_000,
  })
}
