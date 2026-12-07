export function formatMoney(value: number | null | undefined, currency: 'UAH' | 'USD') {
  if (value == null || !Number.isFinite(value)) return '-'
  const digits = Math.abs(value) >= 1 ? 2 : 6
  const n = value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: Math.min(2, digits) })
  return currency === 'UAH' ? `${n} ₴` : `$${n}`
}

export function formatCompactUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return '-'
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}

export function shortAddress(a: string) {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a
}
