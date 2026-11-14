import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'

/**
 * Footer labels for the shared table's TEMPORARY search-all-pages stopgap
 * (shoaibrain/edforge#877, replaced by server-side search in Phase 2).
 */
export function useSearchAllRecordsLabels() {
  const { t } = useTranslation('payments')
  return useMemo(
    () => ({
      searchingAllRecords: t('searchAllRecords.searching'),
      searchAllRecordsCapped: (loadedRows: number) => t('searchAllRecords.capped', { count: loadedRows }),
      searchAllRecordsFailed: (loadedRows: number) => t('searchAllRecords.failed', { count: loadedRows }),
      searchAllRecordsStalled: (loadedRows: number) => t('searchAllRecords.stalled', { count: loadedRows }),
      retry: t('searchAllRecords.retry'),
    }),
    [t],
  )
}
