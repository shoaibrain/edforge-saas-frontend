import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { CalendarGrid, ChartFigure, ColumnChart, gregorianMonthCells, useBreakpoint, type ChartBar, type HeatState } from '@edforge/ui'
import { bsMonthMatrix, bsOf, formatSchoolDate, weekdayName } from '@edforge/date-utils'
import { calendarKind } from '../../lib/finance/calendar'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import type { FinanceOverview } from './useFinanceOverview'
import { PHONE_SURFACE } from './overview-view'

const PHONE_DAYS = 14

/** Money per day this month (the server's current month up to today); the figures are the server's `dailyCollections` (absent on a backend older than edforge#1894). */
export function DailyCollectionsChart({ data }: { data: FinanceOverview }) {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  // The calendar's cells carry a day number and a shade only, so a narrower screen gets columns with their amounts.
  const narrow = useBreakpoint() !== 'desktop'
  const c = (key: string, o?: Record<string, unknown>) => t(`overviewPage.charts.${key}`, vals(o))
  const days = data.server?.dailyCollections
  const short = data.currency.formatShort
  const byDate = useMemo(() => new Map((days ?? []).map((d) => [d.date, d])), [days])
  const sorted = useMemo(() => [...(days ?? [])].sort((a, b) => a.date.localeCompare(b.date)), [days])
  if (sorted.length === 0) return null

  const last = sorted[sorted.length - 1]!
  const total = sorted.reduce((sum, d) => sum + d.collected, 0)
  const best = sorted.reduce((a, b) => (b.collected > a.collected ? b : a))
  const kind = calendarKind(data.settings.calendarSystem)
  const dateOptions = { calendar: kind === 'bs' ? 'bikram_sambat' : 'gregorian', language: i18n.language } as const
  const dayLabel = (iso: string) => formatSchoolDate(iso, 'monthDay', dateOptions)
  const dayNumber = (iso: string) => (kind === 'bs' ? (bsOf(iso)?.day ?? Number(iso.slice(8))) : Number(iso.slice(8)))
  const table = {
    caption: c('daily.title'),
    head: [c('daily.date'), c('daily.collected'), c('daily.payments')],
    rows: sorted.slice(-31).reverse().map((d) => [dayLabel(d.date), short(d.collected), num(d.paymentCount)]),
  }
  const takeaway = best.collected > 0 ? c('daily.best', { day: dayLabel(best.date), amount: short(best.collected) }) : c('daily.none')

  if (narrow) {
    const columns: ChartBar[] = sorted.slice(-PHONE_DAYS).map((d) => ({
      id: d.date,
      label: num(dayNumber(d.date)),
      value: d.collected,
      display: short(d.collected),
      tone: 'teal',
    }))
    return (
      <ChartFigure className={PHONE_SURFACE} title={c('daily.titlePhone', { count: columns.length })} takeaway={takeaway} table={table}>
        <ColumnChart columns={columns} />
      </ChartFigure>
    )
  }

  const max = Math.max(...sorted.map((d) => d.collected), 0)
  const level = (amount: number): HeatState | undefined => {
    if (amount <= 0) return undefined
    const share = amount / max
    return share > 0.75 ? 4 : share > 0.5 ? 3 : share > 0.25 ? 2 : 1
  }
  const lastBs = kind === 'bs' ? bsOf(last.date) : null
  const cells = lastBs ? bsMonthMatrix(lastBs.year, lastBs.month, 0).flat() : gregorianMonthCells(last.date.slice(0, 7), 0)
  return (
    <ChartFigure title={c('daily.title')} takeaway={c('daily.total', { amount: short(total) })} table={table}>
      <div className="p-3">
        <div aria-hidden="true" className="mb-1 grid grid-cols-7 gap-1 text-center text-phone-footnote text-[rgb(var(--text-secondary))]">
          {cells.slice(0, 7).map((cell) => (
            <span key={cell.weekday}>{weekdayName(cell.weekday, i18n.language, 'short')}</span>
          ))}
        </div>
        <CalendarGrid
          days={cells}
          density="heat"
          numeral={lastBs ? 'bs' : 'ad'}
          label={c('daily.title')}
          heat={(cell) => (cell.inMonth ? level(byDate.get(cell.ad)?.collected ?? 0) : undefined)}
          dayLabel={(cell) => (cell.inMonth ? `${dayLabel(cell.ad)}: ${short(byDate.get(cell.ad)?.collected ?? 0)}` : dayLabel(cell.ad))}
        />
      </div>
    </ChartFigure>
  )
}
