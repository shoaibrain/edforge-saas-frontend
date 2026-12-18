/**
 * The feature switches the shell already holds, read without a request. The
 * non-admin settings read (shell-context) carries them and fills the cache;
 * until it has, every switch reads off. Nav, the unread count and Today use
 * this so showing Messages never adds a request to a page.
 */
import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { featureSwitchesQuery, switchIsOn, type FeatureKey } from '@edforge/api-client/features'

export function useCachedSwitches(): (key: FeatureKey) => boolean {
  const switches = useQuery({ ...featureSwitchesQuery(), enabled: false }).data
  return useCallback((key: FeatureKey) => switchIsOn(switches, key), [switches])
}
