import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Every word the HIG primitives show on their own. Read from the `common`
 * namespace (`common.hig.*`, bundled at startup) with English fallbacks, so a
 * module gets en/ne for free and can still override one label per call site.
 */
export interface HigLabels {
  back: string
  /** The back of a setup page opened from the account sheet: "‹ Account". */
  account: string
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
  done: string
  /** The filter button's name while filters are on: "Filters, 2 on". */
  filtersOn: (count: number) => string
  /** A chip's remove button: "Remove filter Absent today". */
  removeFilter: (name: string) => string
  /** The list toolbar's placeholder: "Search students". */
  searchList: (list: string) => string
  /** The empty state of a filtered list: "No students match these filters". */
  noMatches: (list: string) => string
  clearFilters: string
}

export function useHigLabels(overrides?: Partial<HigLabels>): HigLabels {
  const { t } = useTranslation('common')
  return useMemo(
    () => ({
      back: t('hig.back', { defaultValue: 'Back' }),
      account: t('hig.account', { defaultValue: 'Account' }),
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
      done: t('hig.done', { defaultValue: 'Done' }),
      filtersOn: (count: number) => t('hig.filtersOn', { count, defaultValue: 'Filters, {{count}} on' }),
      removeFilter: (name: string) => t('hig.removeFilter', { name, defaultValue: 'Remove filter {{name}}' }),
      searchList: (list: string) => t('hig.searchList', { list, defaultValue: 'Search {{list}}' }),
      noMatches: (list: string) => t('hig.noMatches', { list, defaultValue: 'No {{list}} match these filters' }),
      clearFilters: t('hig.clearFilters', { defaultValue: 'Clear filters' }),
      ...overrides,
    }),
    [t, overrides],
  )
}
