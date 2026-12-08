import Ionicons from '@expo/vector-icons/Ionicons'
import { signature as toSignature } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { getExplorerUrl } from '@wallet-ui/react-native-kit'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useMemo } from 'react'
import { Linking, Share, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { findReceipt, type Receipt } from '@/features/pay/data-access/pay-store'
import { formatMoney, shortAddress } from '@/features/pay/ui/format'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useTheme } from '@/features/shell/data-access/use-theme'

export function PayFeatureReceipt({ signature }: { signature: string }) {
  const receipt = useMemo(() => findReceipt(signature), [signature])
  if (!receipt) {
    return (
      <ShellUiPage>
        <Text className="text-base text-neutral-600">Receipt not found on this phone.</Text>
      </ShellUiPage>
    )
  }
  return <ReceiptView r={receipt} />
}

// A signed transaction that the network has not seen 2 minutes after signing will not
// land: its blockhash has expired. Fake Wallet's "Simulate submitted" also ends up here.
// After 10 minutes a missing status may just be pruned history, so we do not claim
// that nothing was paid on an old receipt.
const NOT_FOUND_AFTER_MS = 120_000
const OLD_RECEIPT_MS = 10 * 60_000

function useChainStatus(sig: string, paidAt: string) {
  const { client } = useAppCluster()
  return useQuery({
    queryFn: async () => {
      const { value } = await client.rpc.getSignatureStatuses([toSignature(sig)], { searchTransactionHistory: true }).send()
      const s = value[0]
      if (!s) {
        const age = Date.now() - Date.parse(paidAt)
        if (age > OLD_RECEIPT_MS) return 'unknown'
        return age > NOT_FOUND_AFTER_MS ? 'notfound' : 'pending'
      }
      if (s.err) return 'failed'
      return s.confirmationStatus ?? 'processed'
    },
    queryKey: ['sig-status', sig],
    refetchInterval: (q) => (q.state.data === 'finalized' || q.state.data === 'failed' || q.state.data === 'notfound' || q.state.data === 'unknown' ? false : 3000),
  })
}

const STATUS = {
  confirmed: { color: 'success', label: 'Confirmed' },
  failed: { color: 'danger', label: 'Failed on chain' },
  finalized: { color: 'success', label: 'Finalized' },
  notfound: { color: 'danger', label: 'Not found' },
  pending: { color: 'warning', label: 'Waiting for the network' },
  processed: { color: 'warning', label: 'Processed' },
  unknown: { color: 'warning', label: 'Status unavailable' },
} as const

const ICON = {
  danger: { color: '#dc2626', name: 'close-circle' },
  success: { color: '#16a34a', name: 'checkmark-circle' },
  warning: { color: '#d97706', name: 'time-outline' },
} as const

function ReceiptView({ r }: { r: Receipt }) {
  const { tintColor } = useTheme()
  const status = useChainStatus(r.signature, r.paidAt)
  const s = STATUS[(status.data ?? 'pending') as keyof typeof STATUS] ?? STATUS.pending
  const explorerUrl = getExplorerUrl({
    network: { id: r.cluster as never, url: '' },
    path: `/tx/${r.signature}`,
    provider: 'solana',
  })

  const lines = [
    `Paid ${r.amount} ${r.symbol}${r.valueUah != null ? ` (≈ ${formatMoney(r.valueUah, 'UAH')}, ${formatMoney(r.valueUsd, 'USD')})` : ''}`,
    `To: ${r.label ? `${r.label}, ` : ''}${r.recipient}`,
    r.memo ? `Memo: ${r.memo}` : null,
    `When: ${new Date(r.paidAt).toLocaleString()}`,
    `Rate: 1 ${r.symbol} = ${formatMoney(r.priceUah, 'UAH')} at ${new Date(r.priceFetchedAt).toLocaleTimeString()} (Data by CoinGecko API)`,
    `Transaction: ${explorerUrl}`,
  ].filter(Boolean)

  return (
    <ShellUiPage>
      <View className="items-center gap-2 pt-2">
        <Ionicons color={ICON[s.color].color} name={ICON[s.color].name} size={64} />
        <Text className="text-3xl font-bold text-neutral-900 dark:text-white">
          {r.amount} {r.symbol}
        </Text>
        <Text className="text-xl text-neutral-700 dark:text-neutral-200">
          ≈ {formatMoney(r.valueUah, 'UAH')} · {formatMoney(r.valueUsd, 'USD')}
        </Text>
        <Chip color={s.color} size="sm" variant="soft">{`${s.label} on ${r.cluster.replace('solana:', '')}`}</Chip>
        {status.data === 'notfound' ? (
          <Text className="text-center text-sm text-red-700 dark:text-red-300">
            The network never received this payment, so nothing was paid. The wallet may not have sent it, or the confirm took too long. Scan the code again to retry.
          </Text>
        ) : null}
      </View>

      <Card className="gap-3 p-5">
        <Row k="To" v={r.label ? `${r.label} (${shortAddress(r.recipient)})` : r.recipient} />
        {r.message ? <Row k="For" v={r.message} /> : null}
        {r.memo ? <Row k="Memo" v={r.memo} /> : null}
        <Row k="Paid by" v={r.payerDomain ? `${r.payerDomain} (${shortAddress(r.payer)})` : shortAddress(r.payer)} />
        {r.payerSeeker ? <Row k="Seeker" v="Genesis Token holder" /> : null}
        <Row k="When" v={new Date(r.paidAt).toLocaleString()} />
        <Row
          k="Rate"
          v={`1 ${r.symbol} = ${formatMoney(r.priceUah, 'UAH')} · ${formatMoney(r.priceUsd, 'USD')} at ${new Date(r.priceFetchedAt).toLocaleTimeString()}`}
        />
        {r.devnetTwin ? <Row k="Note" v="Devnet test token, priced as its mainnet twin" /> : null}
        <Row k="Transaction" v={shortAddress(r.signature)} mono />
        <Text className="text-xs text-neutral-500">Data by CoinGecko API</Text>
      </Card>

      <Button onPress={() => void Share.share({ message: lines.join('\n') })}>
        <View className="flex-row items-center justify-center gap-2">
          <Ionicons color="#fff" name="share-social-outline" size={18} />
          <Button.Label>Share receipt</Button.Label>
        </View>
      </Button>
      <Button variant="outline" onPress={() => void Linking.openURL(explorerUrl)}>
        <View className="flex-row items-center justify-center gap-2">
          <Ionicons color={tintColor} name="open-outline" size={18} />
          <Button.Label>Open in Solana Explorer</Button.Label>
        </View>
      </Button>
    </ShellUiPage>
  )
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <View className="flex-row justify-between gap-4">
      <Text className="text-base text-neutral-500">{k}</Text>
      <Text className={`flex-1 text-right text-base text-neutral-900 dark:text-white ${mono ? 'font-mono' : ''}`}>{v}</Text>
    </View>
  )
}
