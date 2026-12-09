/**
 * The pager's words and the device-side paging (#790 S6-06), shared by
 * `Pager` and `CursorPager`.
 */
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { localDigits } from '@edforge/date-utils'
import { useIsPhonePortrait } from '../../hooks/useBreakpoint'

export interface PagerLabels {
  /** "1–50 of 515" */
  range: (from: number, to: number, total: number) => string
  rowsPerPage: string
  previous: string
  next: string
  page: (page: number) => string
  /** Accessible name of the page list. */
  nav: string
  /** Phone: "25 of 186". */
  shown?: (shown: number, total: number) => string
  /** Phone: "Show 25 more". */
  showMore?: (count: number) => string
}

export type AllPagerLabels = Required<PagerLabels>

/** The pager's words from `common.pager` (en / ne), with digits as the HIG labels show them. */
export function usePagerLabels(): AllPagerLabels {
  const { t, i18n } = useTranslation('common')
  const upright = useIsPhonePortrait()
  const lang = upright ? i18n.language : 'en'
  return useMemo(() => {
    const n = (v: number) => localDigits(v, lang)
    const labels: AllPagerLabels = {
      range: (from, to, total) => t('pager.range', { from: n(from), to: n(to), total: n(total), defaultValue: '{{from}}–{{to}} of {{total}}' }),
      shown: (shown, total) => t('pager.shown', { shown: n(shown), total: n(total), defaultValue: '{{shown}} of {{total}}' }),
      rowsPerPage: t('pager.rowsPerPage', { defaultValue: 'Rows per page' }),
      previous: t('pager.previous', { defaultValue: 'Previous page' }),
      next: t('pager.next', { defaultValue: 'Next page' }),
      page: (page) => t('pager.page', { page: n(page), defaultValue: 'Page {{page}}' }),
      nav: t('pager.nav', { defaultValue: 'Pages' }),
      showMore: (count) => t('hig.showMore', { count, n: n(count), defaultValue: 'Show {{n}} more' }),
    }
    return labels
  }, [t, lang])
}

/** `pages`: numbered pages (tablet, desktop). `more`: "Show 25 more" (phone). `auto`: `more` on a phone. */
export type PagerVariant = 'pages' | 'more' | 'auto'

export interface DevicePage<T> {
  rows: T[]
  /** The page, kept within the pages there are. */
  page: number
  pages: number
  /** 1-based, 0 when there are no rows. */
  from: number
  to: number
  total: number
}

/**
 * One page of the loaded rows. With `more` (the phone), the rows up to the
 * page: page 2 of 25 shows rows 1–50, so "Show 25 more" adds to the list.
 */
export function devicePage<T>(items: readonly T[], opts: { page: number; size: number; more?: boolean }): DevicePage<T> {
  const total = items.length
  const size = Math.max(1, Math.floor(opts.size))
  const pages = Math.max(1, Math.ceil(total / size))
  const page = Math.min(Math.max(1, Math.floor(opts.page) || 1), pages)
  const start = opts.more ? 0 : (page - 1) * size
  const end = Math.min(total, page * size)
  return { rows: items.slice(start, end), page, pages, from: total === 0 ? 0 : start + 1, to: end, total }
}

