import { Stack } from 'expo-router/stack'

import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

export default function PayLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()
  const title = (icon: 'scan-outline' | 'shield-checkmark-outline' | 'receipt-outline' | 'albums-outline', text: string) =>
    function HeaderTitle() {
      return <ShellUiHeaderTitle foregroundColor={foregroundColor} icon={icon} tintColor={tintColor} title={text} />
    }

  return (
    <Stack screenOptions={{ gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen
        name="index"
        options={{
          headerRight: () => <ClusterUiSelect contentWidth={280} triggerClassName="min-w-36 rounded-xl px-3 py-2" />,
          headerTitle: title('scan-outline', 'Scan to pay'),
          title: 'Scan',
        }}
      />
      <Stack.Screen name="confirm" options={{ headerTitle: title('shield-checkmark-outline', 'Check before you pay'), title: 'Check' }} />
      <Stack.Screen name="receipt" options={{ headerTitle: title('receipt-outline', 'Receipt'), title: 'Receipt' }} />
      <Stack.Screen name="receipts" options={{ headerTitle: title('albums-outline', 'Receipts'), title: 'Receipts' }} />
    </Stack>
  )
}
