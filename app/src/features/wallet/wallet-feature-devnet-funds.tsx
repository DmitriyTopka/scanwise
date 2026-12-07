// Shows the full address (copyable) and, on devnet, a way to get test SOL.
// Solana closed the RPC faucet on devnet (requestAirdrop answers 410 since
// 2026), so the button copies the address and opens faucet.solana.com.
import Ionicons from '@expo/vector-icons/Ionicons'
import type { Address } from '@solana/kit'
import * as Clipboard from 'expo-clipboard'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useState } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useTheme } from '@/features/shell/data-access/use-theme'

export const DEVNET_FAUCET_URL = 'https://faucet.solana.com'

export function WalletFeatureDevnetFunds({ address }: { address: Address }) {
  const { cluster } = useAppCluster()
  const { tintColor } = useTheme()
  const [copied, setCopied] = useState(false)
  const [sentToFaucet, setSentToFaucet] = useState(false)
  const isDevnet = cluster.id === 'solana:devnet'

  return (
    <Card className="gap-3 p-4">
      <Text className="text-sm text-neutral-500">Full address</Text>
      <Pressable
        accessibilityHint="Copies the address"
        accessibilityRole="button"
        onPress={async () => {
          await Clipboard.setStringAsync(address)
          setCopied(true)
        }}
      >
        <View className="flex-row items-center gap-2">
          <Text selectable className="flex-1 font-mono text-sm text-neutral-900 dark:text-white">{address}</Text>
          <Ionicons color={tintColor} name={copied ? 'checkmark' : 'copy-outline'} size={18} />
        </View>
      </Pressable>
      {isDevnet ? (
        <>
          <Button
            onPress={async () => {
              await Clipboard.setStringAsync(address)
              setCopied(true)
              setSentToFaucet(true)
              await Linking.openURL(DEVNET_FAUCET_URL).catch(() => undefined)
            }}
            variant="outline"
          >
            <Button.Label>Get devnet SOL for testing</Button.Label>
          </Button>
          <Text className="text-sm text-neutral-500">
            {sentToFaucet
              ? 'Address copied. On the faucet page paste it, choose devnet and request 1 SOL, then come back and refresh the balance.'
              : 'Opens faucet.solana.com with your address on the clipboard. Free test SOL, devnet only.'}
          </Text>
        </>
      ) : null}
    </Card>
  )
}
