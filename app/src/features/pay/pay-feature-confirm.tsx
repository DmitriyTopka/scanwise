import Ionicons from '@expo/vector-icons/Ionicons'
import { address } from '@solana/kit'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useMemo } from 'react'
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { saveReceipt } from '@/features/pay/data-access/pay-store'
import { type Quote, useQuote } from '@/features/pay/data-access/quote-api'
import { formatCompactUsd, formatMoney, shortAddress } from '@/features/pay/ui/format'
import { executePay } from '@/features/pay/util/execute-pay'
import { parseSolanaPayUrl, type TransferRequest } from '@/features/pay/util/parse-solana-pay-url'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { formatError } from '@/features/wallet/util/format-error'

const VERDICT = {
  danger: { color: 'danger', icon: 'warning', label: 'Risky market', text: 'This payment is larger than 10% of the deepest real pool.' },
  deep: { color: 'success', icon: 'checkmark-circle', label: 'Deep market', text: 'Easy to buy and to cash out at this size.' },
  none: { color: 'danger', icon: 'alert-circle', label: 'No real market', text: 'CoinGecko sees no pool with real trading for this token.' },
  thin: { color: 'warning', icon: 'alert', label: 'Thin market', text: 'A payment this size moves the price. The seller may get less than they think.' },
} as const

// MWA error -4 means the wallet signed but its test run of the transaction
// failed, so nothing was sent. On 07.12 the cause was an expired blockhash
// (about a minute between "Sign and pay" and the wallet's confirm); it can also
// be a missing token or too little SOL for fees. We cannot tell which here.
export function payErrorText(error: unknown): string {
  const text = formatError(error)
  if (/not submitted|blockhash/i.test(text)) {
    return 'The wallet signed, but the network rejected the payment in a test run. Nothing was paid. Usual causes: the wallet confirm took over a minute (tap Sign and pay again and confirm right away), or the wallet lacks this token or SOL for the fee.'
  }
  return text
}

export function PayFeatureConfirm({ url }: { url: string }) {
  const parsed = useMemo(() => parseSolanaPayUrl(url), [url])

  if (!parsed.ok || parsed.value.kind !== 'transfer') {
    return (
      <ShellUiPage>
        <Card className="p-4">
          <Text className="text-base text-red-700 dark:text-red-300">
            {parsed.ok ? 'This kind of payment request is not supported yet.' : parsed.error}
          </Text>
        </Card>
      </ShellUiPage>
    )
  }
  return <ConfirmTransfer request={parsed.value} />
}

function ConfirmTransfer({ request }: { request: TransferRequest }) {
  const router = useRouter()
  const wallet = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const mint = request.splToken ?? 'SOL'
  const quote = useQuote(mint, request.amount)
  const q = quote.data
  const payer = wallet.account?.address ?? null
  const { data: payerDomain } = useGetPrimarySkrDomain(payer ?? address('11111111111111111111111111111111'))
  const { data: payerSeeker } = useHasSeekerGenesisToken(payer ?? address('11111111111111111111111111111111'))

  const pay = useMutation({
    mutationFn: async () => {
      let owner = wallet.account?.address
      if (!owner) owner = (await wallet.connect()).address
      const result = await executePay({ client, getTransactionSigner: wallet.getTransactionSigner, owner, request })
      saveReceipt({
        amount: request.amount ?? '0',
        cluster: cluster.id,
        devnetTwin: q?.devnetTwin ?? false,
        label: request.label,
        memo: request.memo,
        message: request.message,
        mint,
        paidAt: new Date().toISOString(),
        payer: owner,
        payerDomain: payer ? (payerDomain ?? null) : null,
        payerSeeker: payer ? Boolean(payerSeeker) : false,
        priceFetchedAt: q?.fetchedAt ?? new Date().toISOString(),
        priceUah: q?.price.uah ?? null,
        priceUsd: q?.price.usd ?? null,
        recipient: request.recipient,
        references: request.references,
        signature: result.signature,
        symbol: q?.token.symbol ?? (request.splToken ? 'tokens' : 'SOL'),
        valueUah: q?.value.uah ?? null,
        valueUsd: q?.value.usd ?? null,
      })
      return result
    },
    onSuccess: (result) => router.replace({ params: { signature: result.signature }, pathname: '/receipt' }),
  })

  return (
    <ShellUiPage>
      <View className="gap-1">
        <Text className="text-sm uppercase tracking-wide text-neutral-500">Pay to</Text>
        <Text className="text-2xl font-bold text-neutral-900 dark:text-white">{request.label || shortAddress(request.recipient)}</Text>
        <Text className="font-mono text-sm text-neutral-500">{request.recipient}</Text>
        {request.message ? <Text className="mt-1 text-base text-neutral-700 dark:text-neutral-300">{request.message}</Text> : null}
      </View>

      <Card className="gap-2 p-5">
        <Text className="text-4xl font-bold text-neutral-900 dark:text-white">
          {request.amount ?? '?'} {q?.token.symbol ?? (request.splToken ? '' : 'SOL')}
        </Text>
        {quote.isLoading ? (
          <ActivityIndicator />
        ) : q ? (
          <>
            <Text className="text-2xl font-semibold text-neutral-800 dark:text-neutral-100">≈ {formatMoney(q.value.uah, 'UAH')}</Text>
            <Text className="text-lg text-neutral-600 dark:text-neutral-300">≈ {formatMoney(q.value.usd, 'USD')}</Text>
            <Text className="text-sm text-neutral-500">
              1 {q.token.symbol} = {formatMoney(q.price.uah, 'UAH')} · {formatMoney(q.price.usd, 'USD')}, at{' '}
              {new Date(q.fetchedAt).toLocaleTimeString()}
            </Text>
          </>
        ) : (
          <Text className="text-base text-red-700 dark:text-red-300">Price unavailable: {formatError(quote.error)}</Text>
        )}
      </Card>

      {q ? <MarketCard q={q} /> : null}

      {cluster.id !== 'solana:mainnet' ? (
        <Text className="text-sm text-neutral-500">
          Market check: live CoinGecko data from Solana mainnet. Payment: {cluster.label}, a test network with no real money.
        </Text>
      ) : null}

      {q?.devnetTwin ? (
        <Text className="text-sm text-neutral-500">
          Devnet test token. Priced as its mainnet twin {shortAddress(q.marketMint)}.
        </Text>
      ) : null}

      {request.memo ? <Text className="text-sm text-neutral-500">Memo on chain: {request.memo}</Text> : null}

      {pay.isError ? (
        <Card className="border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
          <Text accessibilityRole="alert" className="text-base text-red-800 dark:text-red-200">{payErrorText(pay.error)}</Text>
        </Card>
      ) : null}

      <Button isDisabled={pay.isPending || !request.amount} onPress={() => pay.mutate()} size="lg">
        {pay.isPending ? <ActivityIndicator color="#fff" /> : null}
        <Button.Label>{wallet.account ? 'Sign and pay' : 'Connect wallet and pay'}</Button.Label>
      </Button>
      <Text className="text-center text-xs text-neutral-500">
        Network: {cluster.label}. Your wallet app shows the transaction before anything is signed.
      </Text>

      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')}>
        <Text className="text-center text-sm text-neutral-500 underline">Data by CoinGecko API</Text>
      </Pressable>
    </ShellUiPage>
  )
}

function MarketCard({ q }: { q: Quote }) {
  const v = VERDICT[q.liquidity.verdict.level]
  const top = q.liquidity.topPools[0]
  const share = q.liquidity.verdict.share
  const hidden = q.liquidity.hiddenPools
  const biggest = q.liquidity.biggestPool
  const painted = biggest && biggest.credible === false && (biggest.reserveUsd ?? 0) > (top?.reserveUsd ?? 0) ? biggest : null
  return (
    <Card className="gap-3 p-5">
      {painted ? (
        <View accessibilityLabel={`Biggest pool claims ${formatCompactUsd(painted.reserveUsd)}, not counted`} className="gap-1 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800">
          <Text className="text-xs uppercase tracking-wide text-neutral-500">What a simple scanner shows</Text>
          <Text className="text-lg text-neutral-500 line-through">
            Biggest pool: {painted.name}, {formatCompactUsd(painted.reserveUsd)}
          </Text>
          <Text className="text-sm text-amber-700 dark:text-amber-400">
            {painted.trades24h != null ? `${painted.trades24h} trades` : 'Trades unknown'} and {formatCompactUsd(painted.volume24hUsd ?? 0)} volume in 24h.
            Too little real trading to count. Scanwise ignores it.
          </Text>
        </View>
      ) : null}
      <View className="flex-row items-center gap-2">
        <Ionicons color={v.color === 'success' ? '#16a34a' : v.color === 'warning' ? '#d97706' : '#dc2626'} name={v.icon} size={22} />
        <Chip color={v.color} size="sm" variant="soft">{v.label}</Chip>
      </View>
      <Text className="text-base text-neutral-700 dark:text-neutral-200">{v.text}</Text>
      {top ? (
        <Text className="text-base text-neutral-700 dark:text-neutral-200">
          Deepest real pool: {top.name} on {top.dex}, {formatCompactUsd(top.reserveUsd)}
          {share != null ? `. Your payment is ${(share * 100).toFixed(share < 0.0001 ? 4 : 2)}% of it.` : '.'}
        </Text>
      ) : null}
      <Text className="text-sm text-neutral-500">
        Real depth across {q.liquidity.poolsChecked} pools checked: {formatCompactUsd(q.liquidity.credibleReserveUsd)}
      </Text>
      {hidden.count ? (
        <Text className="text-sm text-amber-700 dark:text-amber-400">
          Ignored {hidden.count} pool{hidden.count > 1 ? 's' : ''} with {formatCompactUsd(hidden.reserveUsd)} reserve and too little
          real trading{hidden.example ? ` (like ${hidden.example})` : ''}. Reserve that barely trades is not a market.
        </Text>
      ) : null}
    </Card>
  )
}
