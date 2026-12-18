import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { localDigits } from '@edforge/date-utils'
import { useIsPhonePortrait } from '../../hooks/useBreakpoint'

/**
 * Every word the HIG primitives show on their own. Read from the `common`
 * namespace (`common.hig.*`, bundled at startup) with English fallbacks, so a
 * module gets en/ne for free and can still override one label per call site.
 */
export interface HigLabels {
  /**
   * A count in the language's digits ("३" in Nepali) on a phone held
   * upright; other layouts keep the digits they always had.
   */
  number: (n: number) => string
  back: string
  /** The back of a setup page opened from the account sheet: "‹ Account". */
  account: string
  close: string
  /** A task screen's way out, at the leading end of its bar. */
  cancel: string
  filters: string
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
  const { t, i18n } = useTranslation('common')
  const upright = useIsPhonePortrait()
  const lang = upright ? i18n.language : 'en'
  return useMemo(
    () => ({
      number: (n: number) => localDigits(n, lang),
      back: t('hig.back', { defaultValue: 'Back' }),
      account: t('hig.account', { defaultValue: 'Account' }),
      close: t('hig.close', { defaultValue: 'Close' }),
      filters: t('hig.filters', { defaultValue: 'Filters' }),
      clear: t('hig.clear', { defaultValue: 'Clear' }),
      reset: t('hig.reset', { defaultValue: 'Reset' }),
      apply: t('hig.apply', { defaultValue: 'Apply' }),
      showResults: (count: number) => t('hig.showResults', { count, n: localDigits(count, lang), defaultValue: 'Show {{n}} results' }),
      showMore: (count: number) => t('hig.showMore', { count, n: localDigits(count, lang), defaultValue: 'Show {{n}} more' }),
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
      cancel: t('hig.cancel', { defaultValue: 'Cancel' }),
      filtersOn: (count: number) => t('hig.filtersOn', { count, n: localDigits(count, lang), defaultValue: 'Filters, {{n}} on' }),
      removeFilter: (name: string) => t('hig.removeFilter', { name, defaultValue: 'Remove filter {{name}}' }),
      searchList: (list: string) => t('hig.searchList', { list, defaultValue: 'Search {{list}}' }),
      noMatches: (list: string) => t('hig.noMatches', { list, defaultValue: 'No {{list}} match these filters' }),
      clearFilters: t('hig.clearFilters', { defaultValue: 'Clear filters' }),
      ...overrides,
    }),
    [t, lang, overrides],
  )
}
