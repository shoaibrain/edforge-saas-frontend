import type { ReactNode } from 'react'
import type { FeatureKey } from './keys'
import { useFeature } from './useFeature'

export interface FeatureProps {
  name: FeatureKey
  children: ReactNode
  /** Shown while the feature is dark. Nothing by default. */
  fallback?: ReactNode
}

export function Feature({ name, children, fallback = null }: FeatureProps) {
  return <>{useFeature(name) ? children : fallback}</>
}
