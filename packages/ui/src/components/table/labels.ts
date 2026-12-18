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
}

/** The kit's words, `common.table` in en and ne. */
export function useTableLabels(): TableLabels {
  const { t, i18n } = useTranslation('common')
  const lang = i18n.language === 'ne' ? 'ne-NP' : 'en-IN'
  return useMemo(() => {
    const fmt = new Intl.NumberFormat(lang)
    const n = (v: number) => fmt.format(v)
    return {
      search: (list) => t('table.search', { list, defaultValue: `Search ${list}` }),
      show: t('table.show', { defaultValue: 'Show' }),
      view: t('table.view', { defaultValue: 'View' }),
      list: t('table.list', { defaultValue: 'List' }),
      cards: t('table.cards', { defaultValue: 'Cards' }),
      more: t('table.more', { defaultValue: 'More' }),
      selectRow: (name) => t('selection.row', { name, defaultValue: `Select ${name}` }),
      selectShown: (count) => t('table.selectShown', { n: n(count), count, defaultValue: `Select all ${n(count)} shown` }),
      selected: (count) => t('table.selected', { n: n(count), count, defaultValue: `${n(count)} selected` }),
      selectedAllExcept: (count, except) =>
        t('table.selectedAllExcept', { n: n(count), except: n(except), defaultValue: `All ${n(count)} selected, except ${n(except)}` }),
      selectAll: (count) => t('table.selectAll', { n: n(count), count, defaultValue: `Select all ${n(count)}` }),
      cleared: t('table.cleared', { defaultValue: 'Selection cleared' }),
      clear: t('selection.clearSelection', { defaultValue: 'Clear selection' }),
      clearSearch: t('hig.clearSearch', { defaultValue: 'Clear search' }),
      countLine: (shown, total, noun) =>
        t('table.countLine', { shown: n(shown), total: n(total), noun, defaultValue: `${n(shown)} of ${n(total)} ${noun}` }),
      showAll: t('listState.showAll', { defaultValue: 'Show all' }),
      formatNumber: n,
      quickLook: t('table.quickLook', { defaultValue: 'Quick look' }),
      close: t('table.close', { defaultValue: 'Close' }),
      select: t('table.select', { defaultValue: 'Select' }),
      done: t('table.done', { defaultValue: 'Done' }),
      deselectAll: t('table.deselectAll', { defaultValue: 'Deselect all' }),
    }
  }, [t, lang])
}
