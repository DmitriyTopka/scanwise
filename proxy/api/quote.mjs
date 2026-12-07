// GET /api/quote?mint=<SOL|base58>&amount=<decimal>
// Vercel function. The CoinGecko key lives only in the server environment.
import { buildQuote, makeGetter, parseQuoteQuery } from '../lib/quote.mjs'

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=15' },
  })

export async function GET(request) {
  const apiKey = process.env.COINGECKO_API_KEY
  if (!apiKey) return json(500, { error: 'server is missing COINGECKO_API_KEY' })
  const q = parseQuoteQuery(new URL(request.url).searchParams)
  if (q.error) return json(400, { error: q.error })
  try {
    const { status, body } = await buildQuote(q, makeGetter({ apiKey }))
    return json(status, body)
  } catch (e) {
    return json(502, { error: String(e.message || e) })
  }
}
