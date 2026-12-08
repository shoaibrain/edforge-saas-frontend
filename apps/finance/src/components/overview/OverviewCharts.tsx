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
 * Collected against billed is the band's own strip. Collections by school
 * month wait on a server count by school month (R4B-5): today's count is by
 * calendar month and is not re-bucketed here.
 */
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { ChartFigure, Figure, HorizontalBars, type ChartBar } from '@edforge/ui'
import type { OwedFigures } from '@edforge/finance-services'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import type { FinanceOverview } from './useFinanceOverview'
import { PHONE_SURFACE } from './overview-view'

/** The owed model's four ages, in order, with their crayon. */
function owedAgeBars(owed: OwedFigures): Array<{ id: 'notDue' | 'late1' | 'late31' | 'late60'; value: number; tone: ChartBar['tone'] }> {
  return [
    { id: 'notDue', value: owed.notDue.amount, tone: 'blue' },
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
      takeaway={data.payments !== null ? t('overviewPage.hero.collectedPanel.note', vals({ count: data.payments })) : t('overviewPage.hero.collectedPanel.noteYear')}
      more={{ label: t('overviewPage.hero.collectedPanel.more'), href: '/finance/payments', onClick: () => void navigate({ to: '/payments' }) }}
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
