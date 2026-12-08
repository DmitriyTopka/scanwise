// Parser for Solana Pay transfer requests, following the spec at
// https://docs.solanapay.com/spec. No dependencies so it can be unit tested in Node.

export interface TransferRequest {
  kind: 'transfer'
  recipient: string
  amount: string | null // decimal string exactly as in the QR, never a float
  splToken: string | null
  references: string[]
  label: string | null
  message: string | null
  memo: string | null
}

export interface TransactionRequest {
  kind: 'transaction-request'
  link: string
}

export type ParseResult = { ok: true; value: TransferRequest | TransactionRequest } | { ok: false; error: string }

const BASE58_KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const DECIMAL = /^\d+(\.\d+)?$/

export function parseSolanaPayUrl(raw: string): ParseResult {
  try {
    return parseUnsafe(raw)
  } catch {
    // A malformed %-escape or a broken query must not crash the screen.
    return { ok: false, error: 'This QR could not be read as a Solana Pay request.' }
  }
}

function parseUnsafe(raw: string): ParseResult {
  const text = raw.trim()
  if (!text.toLowerCase().startsWith('solana:')) {
    return { ok: false, error: 'This QR is not a Solana Pay request.' }
  }
  const body = text.slice('solana:'.length)

  if (/^https(:|%3A)/i.test(body)) {
    const link = decodeURIComponent(body)
    return { ok: true, value: { kind: 'transaction-request', link } }
  }

  const [path, query = ''] = splitOnce(body, '?')
  const recipient = decodeURIComponent(path)
  if (!BASE58_KEY.test(recipient)) {
    return { ok: false, error: 'The recipient in this QR is not a valid Solana address.' }
  }

  const params = new URLSearchParams(query)
  const amount = params.get('amount')
  if (amount != null && !DECIMAL.test(amount)) {
    return { ok: false, error: 'The amount in this QR is malformed.' }
  }
  if (params.getAll('amount').length > 1 || params.getAll('spl-token').length > 1) {
    return { ok: false, error: 'This QR repeats a field that must appear once.' }
  }
  const splToken = params.get('spl-token')
  if (splToken != null && !BASE58_KEY.test(splToken)) {
    return { ok: false, error: 'The token in this QR is not a valid mint address.' }
  }
  const references = params.getAll('reference')
  if (references.some((r) => !BASE58_KEY.test(r))) {
    return { ok: false, error: 'A reference in this QR is not a valid Solana address.' }
  }

  return {
    ok: true,
    value: {
      kind: 'transfer',
      recipient,
      amount,
      splToken,
      references,
      label: params.get('label'),
      message: params.get('message'),
      memo: params.get('memo'),
    },
  }
}

// "1.5" with 9 decimals -> 1500000000n. Rejects more fraction digits than the token has.
export function decimalToBaseUnits(amount: string, decimals: number): bigint {
  if (!DECIMAL.test(amount)) throw new Error('Malformed amount')
  const [whole, frac = ''] = amount.split('.')
  if (frac.length > decimals) throw new Error(`Amount has more than ${decimals} decimal places`)
  return BigInt(whole + frac.padEnd(decimals, '0'))
}

function splitOnce(s: string, sep: string): [string, string?] {
  const i = s.indexOf(sep)
  return i === -1 ? [s] : [s.slice(0, i), s.slice(i + 1)]
}
