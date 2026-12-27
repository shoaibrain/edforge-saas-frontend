import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

export interface TableLabels {
  search: (list: string) => string
  show: string
  view: string
  list: string
  cards: string
  more: string
  selectRow: (name: string) => string
  selectShown: (count: number) => string
  selected: (count: number) => string
  selectedAllExcept: (count: number, except: number) => string
  selectAll: (count: number) => string
  cleared: string
  clear: string
  clearSearch: string
  countLine: (shown: number, total: number, noun: string) => string
  showAll: string
  formatNumber: (n: number) => string
  quickLook: string
  close: string
  select: string
  done: string
  deselectAll: string
  showSay: (say: string) => string
  showAllOf: (count: number | undefined, noun: string) => string
  ofTotal: (count: number) => string
  showWhich: (noun: string) => string
  showN: (count: number, noun: string) => string
  showThese: (noun: string) => string
  nothingMatches: string
  waiting: (list: string, count: number) => string
  offlineCounts: string
}

/** The kit's words, `common.table` in en and ne (no inline English: the namespace is always loaded). */
export function useTableLabels(): TableLabels {
  const { t, i18n } = useTranslation('common')
  const lang = i18n.language === 'ne' ? 'ne-NP' : 'en-IN'
  return useMemo(() => {
    const fmt = new Intl.NumberFormat(lang)
    const n = (v: number) => fmt.format(v)
    return {
      search: (list) => t('table.search', { list }),
      show: t('table.show'),
      view: t('table.view'),
      list: t('table.list'),
      cards: t('table.cards'),
      more: t('table.more'),
      selectRow: (name) => t('selection.row', { name }),
      selectShown: (count) => t('table.selectShown', { n: n(count), count }),
      selected: (count) => t('table.selected', { n: n(count), count }),
      selectedAllExcept: (count, except) =>
        t('table.selectedAllExcept', { n: n(count), except: n(except) }),
      selectAll: (count) => t('table.selectAll', { n: n(count), count }),
      cleared: t('table.cleared'),
      clear: t('selection.clearSelection'),
      clearSearch: t('hig.clearSearch'),
      countLine: (shown, total, noun) =>
        t('table.countLine', { shown: n(shown), total: n(total), noun }),
      showAll: t('listState.showAll'),
      formatNumber: n,
      quickLook: t('table.quickLook'),
      close: t('table.close'),
      select: t('table.select'),
      done: t('table.done'),
      deselectAll: t('table.deselectAll'),
      showSay: (say) => t('table.showSay', { say }),
      showAllOf: (count, noun) => (count === undefined ? t('table.showAllOf', { n: '', noun }).replace('  ', ' ') : t('table.showAllOf', { n: n(count), noun })),
      ofTotal: (count) => t('table.ofTotal', { n: n(count) }),
      showWhich: (noun) => t('table.showWhich', { noun }),
      showN: (count, noun) => t('table.showN', { n: n(count), noun }),
      showThese: (noun) => t('table.showThese', { noun }),
      nothingMatches: t('table.nothingMatches'),
      waiting: (list, count) => t('table.waiting', { list, count }),
      offlineCounts: t('table.offlineCounts'),
    }
  }, [t, lang])
}
