import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { FeatureKey } from './keys'
import { featureSwitchesQuery, switchIsOn } from './switches'

export interface FeatureSwitchesState {
  isOn: (key: FeatureKey) => boolean
  /** `loading` and `error` both read every switch as off. */
  status: 'loading' | 'error' | 'ready'
}

export function useFeatureSwitches(): FeatureSwitchesState {
  const { data, status } = useQuery(featureSwitchesQuery())
  const ready = status === 'success'
  const isOn = useCallback((key: FeatureKey) => ready && switchIsOn(data, key), [ready, data])
  return { isOn, status: status === 'pending' ? 'loading' : ready ? 'ready' : 'error' }
}

export function useFeature(key: FeatureKey): boolean {
  return useFeatureSwitches().isOn(key)
}
