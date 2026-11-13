import { createContext, useContext } from 'react'

/**
 * Whether the tenant's settings failed to load, and a retry. Kept apart from
 * the settings context: when it is true, surfaces still render (in the
 * defaults) but the time zone is not the school's, so date-sensitive code
 * must not treat the seed's UTC as the school's day.
 */
export interface FinanceSettingsStatus {
  failed: boolean
  retry: () => void
}

export const FinanceSettingsStatusContext = createContext<FinanceSettingsStatus>({
  failed: false,
  retry: () => undefined,
})

export function useFinanceSettingsStatus(): FinanceSettingsStatus {
  return useContext(FinanceSettingsStatusContext)
}
