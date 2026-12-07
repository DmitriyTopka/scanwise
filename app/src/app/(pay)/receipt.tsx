import { useLocalSearchParams } from 'expo-router'

import { PayFeatureReceipt } from '@/features/pay/pay-feature-receipt'

export default function ReceiptScreen() {
  const { signature } = useLocalSearchParams<{ signature?: string }>()
  return <PayFeatureReceipt signature={typeof signature === 'string' ? signature : ''} />
}
