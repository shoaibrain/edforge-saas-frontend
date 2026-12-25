/**
 * The Finance overview's charts (Round 4, C-08), under the band. Every figure
 * is one the page already reads (no new request):
 *
 * - Owed by age: the owed model's not due and three late ages
 *   (`owedSummary`), the one Today and Student accounts read; previous dues
 *   sit under it, named apart. Left out when the model gives no figure (the
 *   band says why);
 * - Paid by method: the year's payments split by method
 *   (`paymentsByGatewayAmount`), as amounts and shares. When the server sends
 *   no split the chart is left out, never drawn as 0.
 *
 * - Collected by school month: the year's `monthlyCollections` when the
 *   server counts by school month (R4B-5, each month with its first and last
 *   AD day). An older server's UTC-month count is not re-bucketed: the chart
 *   is left out.
 *
 * Collected against billed is the band's own strip. When the server splits
 * not due into due later and due today, Owed by age shows both.
 */
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { ChartFigure, ColumnChart, Figure, HorizontalBars, type ChartBar } from '@edforge/ui'
import type { OwedFigures } from '@edforge/finance-services'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import type { FinanceOverview } from './useFinanceOverview'
import { PHONE_SURFACE } from './overview-view'
import { calendarKind, monthName, monthShort } from '../../lib/finance/calendar'
import { schoolMonthCollections } from '../../lib/finance/monthly-collections'

/** The owed model's four ages, in order, with their crayon. */
function owedAgeBars(owed: OwedFigures): Array<{ id: 'notDue' | 'dueLater' | 'dueToday' | 'late1' | 'late31' | 'late60'; value: number; tone: ChartBar['tone'] }> {
  const split = owed.notDueSplit
  return [
    ...(split
      ? ([
          { id: 'dueLater', value: split.later.amount, tone: 'blue' },
          { id: 'dueToday', value: split.today.amount, tone: 'teal' },
        ] as const)
      : ([{ id: 'notDue', value: owed.notDue.amount, tone: 'blue' }] as const)),
    { id: 'late1', value: owed.lateAges['1-30'].amount, tone: 'gold' },
    { id: 'late31', value: owed.lateAges['31-60'].amount, tone: 'orange' },
    { id: 'late60', value: owed.lateAges['60+'].amount, tone: 'red' },
  ]
}

export function OwedByAgeChart({ owed, short }: { owed: OwedFigures; short: (n: number) => string }) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const c = (key: string, o?: Record<string, unknown>) => t(`overviewPage.charts.${key}`, vals(o))
  const om = (key: string, o?: Record<string, unknown>) => t(`overviewPage.owedModel.${key}`, vals(o))
  const bars: ChartBar[] = owedAgeBars(owed).map((b) => ({ ...b, label: c(`ages.${b.id}`), display: short(b.value) }))
  const latePct = owed.owed > 0 ? Math.round((owed.late.amount / owed.owed) * 100) : 0
  const prev = owed.previousDues
  return (
    <ChartFigure
      className={PHONE_SURFACE}
      title={<Figure name="owed" value={owed.owed}>{t('overviewPage.hero.owedBracket', vals({ amount: short(owed.owed) }))}</Figure>}
      takeaway={owed.owed <= 0 ? c('owed.none') : owed.late.amount > 0 ? c('owed.latePart', { pct: num(latePct) }) : c('owed.noneLate')}
      table={{
        caption: c('owed.caption'),
        head: [c('owed.age'), c('owed.amount')],
        rows: bars.map((b) => [b.label, b.display]),
      }}
      foot={prev ? (prev.accounts === undefined ? om('previousAmount', { amount: short(prev.amount) }) : om('previous', { amount: short(prev.amount), count: prev.accounts })) : undefined}
    >
      <HorizontalBars bars={bars} />
    </ChartFigure>
  )
}

export function MethodsChart({ data }: { data: FinanceOverview }) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const navigate = useNavigate()
  const c = (key: string, o?: Record<string, unknown>) => t(`overviewPage.charts.${key}`, vals(o))
  const methods = data.methods
  if (!methods) return null
  const short = data.currency.formatShort
  const methodsTotal = methods.reduce((sum, m) => sum + m.amount, 0)
  const bars: ChartBar[] = methods.map((m) => ({
    id: m.method,
    label: t(`overviewPage.methods.${m.method}`),
    value: m.amount,
    display: `${short(m.amount)} · ${num(m.pct)}%`,
    tone: m.method === 'cash' ? 'teal' : m.method === 'online' ? 'violet' : m.method === 'bank_transfer' ? 'blue' : 'gold',
  }))
  return (
    <ChartFigure
      className={PHONE_SURFACE}
      title={c('methods.title')}
      takeaway={data.payments !== null ? c('methods.note', { count: data.payments }) : c('methods.noteYear')}
      more={{ label: c('methods.more'), href: '/finance/payments', onClick: () => void navigate({ to: '/payments' }) }}
      foot={c('methods.total', { amount: data.currency.formatWhole(methodsTotal) })}
      table={{
        caption: c('methods.title'),
        head: [c('methods.method'), c('methods.amount'), c('methods.share')],
        rows: methods.map((m) => [t(`overviewPage.methods.${m.method}`), short(m.amount), `${num(m.pct)}%`]),
      }}
    >
      <HorizontalBars bars={bars} />
    </ChartFigure>
  )
}

/** Collected by school month (R4B-5): left out until the server counts by school month. */
export function MonthlyCollectionsChart({ data }: { data: FinanceOverview }) {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const c = (key: string, o?: Record<string, unknown>) => t(`overviewPage.charts.${key}`, vals(o))
  const kind = calendarKind(data.settings.calendarSystem)
  const months = schoolMonthCollections(data.server?.monthlyCollections, kind)
  if (months.length === 0) return null
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const short = data.currency.formatShort
  const columns: ChartBar[] = months.map((m) => ({
    id: `${m.month.year}-${m.month.month}`,
    label: monthShort(m.month, kind, lang),
    value: m.collected,
    display: short(m.collected),
    tone: 'teal',
  }))
  const best = months.reduce((a, b) => (b.collected > a.collected ? b : a))
  return (
    <ChartFigure
      className={PHONE_SURFACE}
      title={c('months.title')}
      takeaway={best.collected > 0 ? c('months.best', { month: monthName(best.month, kind, lang), amount: short(best.collected) }) : c('months.none')}
      table={{
        caption: c('months.title'),
        head: [c('months.month'), c('months.collected'), c('months.billed'), c('months.payments')],
        rows: months.map((m) => [`${monthName(m.month, kind, lang)} ${num(m.month.year)}`, short(m.collected), short(m.invoiced), num(m.payments)]),
      }}
    >
      <ColumnChart columns={columns} />
    </ChartFigure>
  )
}
