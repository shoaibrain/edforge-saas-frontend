import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'

/** Footer labels for the finance server-paginated tables (Sprint 11 Phase 2 server search). */
export function useServerTableLabels() {
  const { t } = useTranslation('payments')
  return useMemo(
    () => ({
      partialSearch: t('serverSearch.partial'),
      continueSearching: t('serverSearch.continue'),
    }),
    [t],
  )
}
