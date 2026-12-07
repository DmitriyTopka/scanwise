// GET /api/demo: a page of Solana Pay QR codes for judges.
// Open it on a laptop and scan with the phone, or open it on the phone and tap a link.
import QRCode from 'qrcode'
import { randomBytes } from 'node:crypto'
import { makeGetter } from '../lib/quote.mjs'

// Demo shop on devnet. Only its public key is needed to receive test payments.
export const DEMO_MERCHANT = '8rH5tV8b8abXexYvU59feHAdSos8tVtW2Z4veQ1LHKnp'

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function base58(bytes) {
  let n = BigInt('0x' + Buffer.from(bytes).toString('hex'))
  let s = ''
  while (n > 0n) {
    s = B58[Number(n % 58n)] + s
    n /= 58n
  }
  for (const b of bytes) {
    if (b !== 0) break
    s = '1' + s
  }
  return s
}

export function payUrl({ recipient, amount, splToken, label, message, memo }) {
  const p = new URLSearchParams()
  p.set('amount', amount)
  if (splToken) p.set('spl-token', splToken)
  p.set('reference', base58(randomBytes(32)))
  p.set('label', label)
  p.set('message', message)
  if (memo) p.set('memo', memo)
  return `solana:${recipient}?${p.toString().replace(/\+/g, '%20')}`
}

// The newest Solana pool CoinGecko has seen: the long tail, minutes old.
async function newestToken(get) {
  try {
    const d = await get('/onchain/networks/solana/new_pools?page=1')
    for (const p of d?.data || []) {
      const price = Number(p.attributes?.base_token_price_usd)
      const id = p.relationships?.base_token?.data?.id || ''
      const mint = id.replace(/^solana_/, '')
      if (price > 0 && mint && !mint.startsWith('So111')) {
        const amount = Math.max(1, Math.round(20 / price))
        return { mint, amount: String(amount), name: p.attributes?.name, createdAt: p.attributes?.pool_created_at }
      }
    }
  } catch {}
  return null
}

// A token whose biggest pools are huge on paper and nearly untraded: what a
// "largest pool" scanner calls a deep market. Picked from the top SOL pools
// on CoinGecko on 07.12 (MONERO / SOL, 1.8B USD reserve, 0.2% turnover).
export const INFLATED_TOKEN = { mint: 'ACoY7sMsudK16wfQaiJUidvwE8x5nWTXZGZGHUpdS4hM', name: 'MONERO' }

async function inflatedAmount(get) {
  try {
    const d = await get(`/onchain/networks/solana/tokens/${INFLATED_TOKEN.mint}`)
    const price = Number(d?.data?.attributes?.price_usd)
    const a = String(Number((20 / price).toPrecision(2)))
    if (price > 0 && /^\d+(\.\d+)?$/.test(a)) return a
  } catch {}
  return '1000'
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

async function card(title, note, url) {
  const svg = await QRCode.toString(url, { errorCorrectionLevel: 'M', margin: 1, type: 'svg', width: 260 })
  return `<section><h2>${esc(title)}</h2><p>${esc(note)}</p><div class="qr">${svg}</div>
<p><a href="${esc(url)}">Open in Scanwise</a> (on the phone)</p><code>${esc(url)}</code></section>`
}

export async function GET() {
  const apiKey = process.env.COINGECKO_API_KEY
  const get = apiKey ? makeGetter({ apiKey, ttlMs: 60000 }) : null
  const [fresh, inflated] = get ? await Promise.all([newestToken(get), inflatedAmount(get)]) : [null, '1000']

  const cards = [
    await card(
      '1. Coffee, 0.02 SOL (pays on devnet)',
      'A normal payment. Scan it, check the hryvnia price, sign with the wallet, get a receipt.',
      payUrl({ amount: '0.02', label: 'Kyiv Coffee Cart', memo: 'order-42', message: 'Flat white', recipient: DEMO_MERCHANT }),
    ),
    await card(
      `2. ${INFLATED_TOKEN.name}: a billion-dollar pool nobody trades`,
      'A small payment in a token whose biggest pools claim huge reserves with very few trades. A scanner that trusts the biggest pool says "deep market". Scanwise counts trades and turnover, ignores the painted pools and tells you how much it threw out. Mainnet token: the market check is live, payment on devnet stops with a clear error.',
      payUrl({ amount: inflated, label: 'Inflated pool test', message: 'Check before you pay', recipient: DEMO_MERCHANT, splToken: INFLATED_TOKEN.mint }),
    ),
  ]
  if (fresh) {
    cards.push(
      await card(
        `3. A token born ${fresh.createdAt ? new Date(fresh.createdAt).toUTCString() : 'minutes ago'}`,
        `About $20 in ${fresh.name}, a pool CoinGecko saw minutes ago. Mainnet token: the check works, payment on devnet stops with a clear error. This is the case the app exists for.`,
        payUrl({ amount: fresh.amount, label: 'Fresh token test', message: 'Check before you pay', recipient: DEMO_MERCHANT, splToken: fresh.mint }),
      ),
    )
  }

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Scanwise demo QR codes</title><style>
body{font-family:system-ui,sans-serif;max-width:720px;margin:24px auto;padding:0 16px;color:#111}
section{border:1px solid #ddd;border-radius:16px;padding:16px;margin:16px 0}.qr svg{width:260px;height:260px}
code{display:block;word-break:break-all;font-size:12px;color:#555}h1{margin-bottom:4px}
</style></head><body><h1>Scanwise demo QR codes</h1>
<p>Each page load makes a new reference key, so every payment is unique. Prices and market depth: Data by CoinGecko API.</p>
${cards.join('\n')}</body></html>`
  return new Response(html, { headers: { 'cache-control': 'no-store', 'content-type': 'text/html; charset=utf-8' } })
}
