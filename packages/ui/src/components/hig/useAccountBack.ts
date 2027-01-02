/**
 * "‹ Account" on a setup page opened from the phone account sheet (#760,
 * phone spec §6.6, spike CA-6).
 *
 * While the page is on the sheet's trip (`@edforge/config/account-sheet`), its
 * back reads "Account" and returns to the page the sheet was opened over, with
 * the sheet showing again. Reached any other way, the page keeps `fallback`,
 * its own parent ("‹ Academics", "‹ Settings").
 */
import { useSyncExternalStore } from 'react'
import { accountTripFor, returnToAccount, subscribeAccountSheet } from '@edforge/config/account-sheet'
import type { AppPath } from '@edforge/config/back'
import type { MobilePageBack } from './MobilePageFrame'
import { useHigLabels } from './labels'

const pathname = () => (typeof window === 'undefined' ? '' : window.location.pathname)

export function useAccountBack(fallback: MobilePageBack): MobilePageBack {
  const labels = useHigLabels()
  const trip = useSyncExternalStore(subscribeAccountSheet, () => accountTripFor(pathname()), () => null)
  if (!trip) return fallback
  return {
    label: labels.account,
    // The page the sheet was opened over, so a real one.
    href: trip.from as AppPath,
    onPress: () => {
      if (!returnToAccount(pathname())) fallback.onPress?.()
    },
  }
}
