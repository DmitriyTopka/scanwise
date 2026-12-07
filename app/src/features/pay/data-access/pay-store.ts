// Local list of receipts, kept on the phone only.
import { createMMKV } from 'react-native-mmkv'

export interface Receipt {
  signature: string
  cluster: string
  paidAt: string
  recipient: string
  label: string | null
  message: string | null
  memo: string | null
  amount: string
  symbol: string
  mint: string
  valueUsd: number | null
  valueUah: number | null
  priceUsd: number | null
  priceUah: number | null
  priceFetchedAt: string
  devnetTwin: boolean
  payer: string
  payerDomain: string | null
  // Seeker Genesis Token on mainnet for the paying wallet (absent on old receipts).
  payerSeeker?: boolean
  references: string[]
}

const storage = createMMKV({ id: 'receipts' })
const KEY = 'receipts:v1'

export function loadReceipts(): Receipt[] {
  try {
    return JSON.parse(storage.getString(KEY) || '[]') as Receipt[]
  } catch {
    return []
  }
}

export function saveReceipt(r: Receipt) {
  const all = [r, ...loadReceipts().filter((x) => x.signature !== r.signature)].slice(0, 200)
  storage.set(KEY, JSON.stringify(all))
}

export function findReceipt(signature: string) {
  return loadReceipts().find((r) => r.signature === signature) ?? null
}
