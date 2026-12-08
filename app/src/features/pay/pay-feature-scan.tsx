import Ionicons from '@expo/vector-icons/Ionicons'
import * as Clipboard from 'expo-clipboard'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useFocusEffect, useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useCallback, useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { loadReceipts, type Receipt } from '@/features/pay/data-access/pay-store'
import { formatMoney } from '@/features/pay/ui/format'
import { parseSolanaPayUrl } from '@/features/pay/util/parse-solana-pay-url'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

export function PayFeatureScan() {
  const router = useRouter()
  const { tintColor } = useTheme()
  const [permission, requestPermission] = useCameraPermissions()
  const [error, setError] = useState<string | null>(null)
  const [cameraOn, setCameraOn] = useState(true)
  const [recent, setRecent] = useState<Receipt[]>([])
  const handled = useRef(false)

  useFocusEffect(
    useCallback(() => {
      handled.current = false
      setCameraOn(true)
      setRecent(loadReceipts().slice(0, 3))
      return () => setCameraOn(false)
    }, []),
  )

  const open = useCallback(
    (raw: string) => {
      const parsed = parseSolanaPayUrl(raw)
      if (!parsed.ok) {
        setError(parsed.error)
        return false
      }
      if (parsed.value.kind === 'transaction-request') {
        setError('This QR asks the app to fetch a transaction from a website. That kind is not supported yet.')
        return false
      }
      setError(null)
      handled.current = true
      router.push({ params: { url: raw }, pathname: '/confirm' })
      return true
    },
    [router],
  )

  async function pasteFromClipboard() {
    const text = await Clipboard.getStringAsync()
    if (!text) {
      setError('The clipboard is empty. Copy a solana: payment link first.')
      return
    }
    open(text)
  }

  return (
    <ShellUiPage>
      <Text className="text-base leading-6 text-neutral-600 dark:text-neutral-300">
        Point the camera at a Solana Pay QR. Before you sign, you see the price in hryvnia and dollars and whether the
        token has a real market behind it.
      </Text>

      <View className="aspect-square w-full overflow-hidden rounded-3xl bg-neutral-900">
        {permission?.granted ? (
          cameraOn ? (
            <CameraView
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              facing="back"
              onBarcodeScanned={({ data }) => {
                if (!handled.current) open(data)
              }}
              style={{ flex: 1 }}
            />
          ) : null
        ) : (
          <View className="flex-1 items-center justify-center gap-4 p-6">
            <Ionicons color="#fff" name="camera-outline" size={48} />
            <Text className="text-center text-base text-white">The camera is used only to read the payment QR.</Text>
            <Button onPress={() => void requestPermission()}>
              <Button.Label>Allow camera</Button.Label>
            </Button>
          </View>
        )}
        <View pointerEvents="none" className="absolute inset-10 rounded-2xl border-2 border-white/70" />
      </View>

      {error ? (
        <Card className="border border-red-300 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
          <Text accessibilityRole="alert" className="text-base text-red-800 dark:text-red-200">
            {error}
          </Text>
        </Card>
      ) : null}

      <Button variant="outline" onPress={() => void pasteFromClipboard()}>
        <View className="flex-row items-center justify-center gap-2">
          <Ionicons color={tintColor} name="clipboard-outline" size={18} />
          <Button.Label>Paste a payment link</Button.Label>
        </View>
      </Button>

      {recent.length ? (
        <View className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-semibold text-neutral-900 dark:text-white">Recent receipts</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push('/receipts')}>
              <Text className="text-base text-blue-600 dark:text-blue-400">All</Text>
            </Pressable>
          </View>
          {recent.map((r) => (
            <Pressable
              accessibilityRole="button"
              key={r.signature}
              onPress={() => router.push({ params: { signature: r.signature }, pathname: '/receipt' })}
            >
              <Card className="flex-row items-center justify-between p-4">
                <View className="flex-1">
                  <Text className="text-base font-semibold text-neutral-900 dark:text-white">
                    {r.label || 'Payment'}
                  </Text>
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
          <Text className="text-xs text-neutral-500">Data by CoinGecko API</Text>
        </View>
      ) : null}
    </ShellUiPage>
  )
}
