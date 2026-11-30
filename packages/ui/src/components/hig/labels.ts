import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Every word the HIG primitives show on their own. Read from the `common`
 * namespace (`common.hig.*`, bundled at startup) with English fallbacks, so a
 * module gets en/ne for free and can still override one label per call site.
 */
export interface HigLabels {
  back: string
  close: string
  filters: string
  filtersCount: (count: number) => string
  clear: string
  reset: string
  apply: string
  showResults: (count: number) => string
  showMore: (count: number) => string
  search: string
  clearSearch: string
  saved: string
  saving: string
  unsavedChanges: string
  notSaved: string
  tryAgain: string
  undo: string
  offline: string
  loading: string
}

export function useHigLabels(overrides?: Partial<HigLabels>): HigLabels {
  const { t } = useTranslation('common')
  return useMemo(
    () => ({
      back: t('hig.back', { defaultValue: 'Back' }),
      close: t('hig.close', { defaultValue: 'Close' }),
      filters: t('hig.filters', { defaultValue: 'Filters' }),
      filtersCount: (count: number) => t('hig.filtersCount', { count, defaultValue: 'Filters · {{count}}' }),
      clear: t('hig.clear', { defaultValue: 'Clear' }),
      reset: t('hig.reset', { defaultValue: 'Reset' }),
      apply: t('hig.apply', { defaultValue: 'Apply' }),
      showResults: (count: number) => t('hig.showResults', { count, defaultValue: 'Show {{count}} results' }),
      showMore: (count: number) => t('hig.showMore', { count, defaultValue: 'Show {{count}} more' }),
      search: t('hig.search', { defaultValue: 'Search' }),
      clearSearch: t('hig.clearSearch', { defaultValue: 'Clear search' }),
      saved: t('hig.saved', { defaultValue: 'Saved' }),
      saving: t('hig.saving', { defaultValue: 'Saving…' }),
      unsavedChanges: t('hig.unsavedChanges', { defaultValue: 'Unsaved changes' }),
      notSaved: t('hig.notSaved', { defaultValue: 'Not saved: check your connection' }),
      tryAgain: t('hig.tryAgain', { defaultValue: 'Try again' }),
      undo: t('hig.undo', { defaultValue: 'Undo' }),
      offline: t('hig.offline', { defaultValue: 'No internet. Your work is kept on this phone.' }),
      loading: t('hig.loading', { defaultValue: 'Loading' }),
      ...overrides,
    }),
    [t, overrides],
  )
}
