import { useLocalSearchParams } from 'expo-router'

import { PayFeatureConfirm } from '@/features/pay/pay-feature-confirm'

export default function Confirm() {
  const { url } = useLocalSearchParams<{ url?: string }>()
  return <PayFeatureConfirm url={typeof url === 'string' ? url : ''} />
}
