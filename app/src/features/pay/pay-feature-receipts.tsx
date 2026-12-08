import { useFocusEffect, useRouter } from 'expo-router'
import { Card } from 'heroui-native/card'
import { useCallback, useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { loadReceipts, type Receipt } from '@/features/pay/data-access/pay-store'
import { formatMoney } from '@/features/pay/ui/format'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

export function PayFeatureReceipts() {
  const router = useRouter()
  const [all, setAll] = useState<Receipt[]>([])
  useFocusEffect(useCallback(() => setAll(loadReceipts()), []))
  const totalUah = all.reduce((s, r) => s + (r.valueUah ?? 0), 0)

  return (
    <ShellUiPage>
      <Text className="text-base text-neutral-600 dark:text-neutral-300">
        {all.length ? `${all.length} payments, ≈ ${formatMoney(totalUah, 'UAH')} at the rate of each payment.` : 'No payments yet.'}
      </Text>
      {all.map((r) => (
        <Pressable accessibilityRole="button" key={r.signature} onPress={() => router.push({ params: { signature: r.signature }, pathname: '/receipt' })}>
          <Card className="flex-row items-center justify-between p-4">
            <View className="flex-1">
              <Text className="text-base font-semibold text-neutral-900 dark:text-white">{r.label || 'Payment'}</Text>
              <Text className="text-sm text-neutral-500">{new Date(r.paidAt).toLocaleString()}</Text>
            </View>
            <View className="items-end">
              <Text className="text-base font-semibold text-neutral-900 dark:text-white">
                {r.amount} {r.symbol}
              </Text>
              <Text className="text-sm text-neutral-500">{formatMoney(r.valueUah, 'UAH')}</Text>
            </View>
          </Card>
        </Pressable>
      ))}
      {all.length ? <Text className="text-xs text-neutral-500">Hryvnia values at the rate of each payment. Data by CoinGecko API</Text> : null}
    </ShellUiPage>
  )
}
