/**
 * The Overview band: the year (or a month, or today) on the school's month
 * chart, then three questions in order: did money come in, are this
 * period's bills being paid, and what is owed now and how late (open
 * invoices by days past due; the rest of what accounts owe apart).
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { MonthStrip, MonthStripKey, PulseBand, PulseSection, StackBar, cn, type MonthStripMonth } from '@edforge/ui'
import { monthName, type CalendarKind, type PaymentMethod } from '../../lib/finance'
import type { OverviewFigures, OverviewPeriod } from './overview-view'

/** Owed now: what student accounts owe, and the part on open invoices by days past due; `rest` is the remainder (previous dues and other). */
export interface OwedBand {
  owed: number
  owing: number
  accounts: number
  notDue: number
  d1_30: number
  d31_60: number
  d60plus: number
  rest: number
}

const METHOD_TONE: Record<PaymentMethod, string> = {
  cash: 'bg-[rgb(var(--crayon-gold))]',
  bank_transfer: 'bg-[rgb(var(--crayon-blue))]',
  cheque: 'bg-[rgb(var(--crayon-orange))]',
  online: 'bg-[rgb(var(--crayon-violet))]',
}

export function OverviewBand(p: {
  figures: OverviewFigures
  owed: OwedBand
  period: OverviewPeriod
  periodName: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  loading: boolean
  owedLoading: boolean
  money: (n: number) => string
  short: (n: number) => string
  head: ReactNode
  onMonth: (key: string | null) => void
  accountsLink: ReactNode
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.${key}`, o)
  const f = p.figures
  const m = f.moneyIn
  const b = f.billed
  const o = p.owed
  const L = p.loading
  const OL = p.owedLoading
  const methods = (Object.keys(m.byMethod) as PaymentMethod[]).filter((x) => m.byMethod[x] > 0)
  const methodTotal = methods.reduce((n, x) => n + m.byMethod[x], 0)
  const byCount = m.basis === 'count'
  const methodText = (x: PaymentMethod) => (byCount ? k('in.byCount', { method: k(`methods.${x}`), count: m.byMethod[x] }) : `${k(`methods.${x}`)} ${p.money(m.byMethod[x])}`)
  const months: MonthStripMonth[] = f.strip.map((s) => {
    const name = monthName(s.month, p.calendar, p.lang)
    return {
      key: s.key,
      label: name,
      series: [{ tone: 'gold', value: s.billed }, { tone: 'teal', value: s.paid }],
      value: s.billed > 0 ? p.short(s.billed) : '—',
      sub: s.billed > 0 ? `${s.percent}%` : undefined,
      now: s.key === f.currentKey,
      later: s.key > f.currentKey,
      ariaLabel: s.key > f.currentKey ? k('strip.later', { month: name }) : k('strip.aria', { month: name, billed: p.money(s.billed), pct: s.percent }),
    }
  })
  const ages = [
    { id: 'notDue', value: o.notDue, tone: 'rest' as const },
    { id: 'd1_30', value: o.d1_30, tone: 'part' as const },
    { id: 'd31_60', value: o.d31_60, tone: 'part' as const },
    { id: 'd60plus', value: o.d60plus, tone: 'red' as const },
    { id: 'rest', value: o.rest, tone: 'violet' as const },
  ]
  return (
    <PulseBand
      label={k('band')}
      head={p.head}
      lead={
        <MonthStrip
          months={months}
          value={p.period.kind === 'month' ? p.period.key : null}
          onChange={(key) => p.onMonth(key && key > f.currentKey ? null : key)}
          label={k('strip.label')}
          nowLabel={k('strip.now')}
          accent="gold"
          all={{ label: k('strip.allYear'), value: L ? '—' : p.short(f.year.billed), sub: `${f.year.percent}%`, ariaLabel: k('strip.allAria', { billed: p.money(f.year.billed), pct: f.year.percent }) }}
          legend={
            <>
              <MonthStripKey tone="gold">{k('strip.billed')}</MonthStripKey>
              <MonthStripKey tone="teal">{k('strip.paid')}</MonthStripKey>
              <span>{k('strip.percent')}</span>
            </>
          }
        />
      }
    >
      <PulseSection
        tone="teal"
        label={k('in.label', { period: p.periodName })}
        value={L ? '—' : p.money(m.amount)}
        unit={L ? undefined : k('in.unit', { count: m.payments, refunds: m.refunds })}
        caption={L ? undefined : m.byMethod.cheque > 0 ? k('in.cheques') : undefined}
      >
        <span role="img" aria-label={methods.map(methodText).join(', ') || k('in.none')} className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
          {methods.map((x) => <span key={x} className={cn('block h-full', METHOD_TONE[x])} style={{ flexGrow: m.byMethod[x], flexBasis: 0 }} />)}
        </span>
        {!L && methods.length > 0 && (
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
            {methods.map((x) => (
              <span key={x} className="inline-flex items-center gap-1.5">
                <i className={cn('inline-block h-2 w-2 rounded-sm', METHOD_TONE[x])} aria-hidden="true" />
                {byCount ? methodText(x) : `${k(`methods.${x}`)} ${methodTotal > 0 ? Math.round((m.byMethod[x] / methodTotal) * 100) : 0}%`}
              </span>
            ))}
          </span>
        )}
      </PulseSection>
      <PulseSection
        tone="gold"
        label={k('billed.label', { period: p.periodName })}
        caption={L ? undefined : p.period.kind === 'today' && b.billed === 0 ? k('billed.noneToday') : b.billed > 0 ? k('billed.caption', { pct: b.percent }) : k('billed.none')}
      >
        <span className="flex items-center gap-3">
          {!L && b.billed > 0 && (
            <span
              role="img"
              aria-label={k('billed.ring', { pct: b.percent })}
              className="grid h-14 w-14 flex-none place-items-center rounded-full"
              // allow-presentation-style: the ring's fill is the share paid, a value only known at render
              style={{ background: `conic-gradient(rgb(var(--crayon-teal)) ${b.percent}%, rgb(var(--background-tertiary)) 0)` }}>
              <b className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--background-primary))] text-sm font-bold tabular-nums text-[rgb(var(--text-primary))]">{b.percent}%</b>
            </span>
          )}
          <span className="flex flex-col">
            <b className="text-3xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{L ? '—' : p.money(b.billed)}</b>
            {!L && <span className="text-sm text-[rgb(var(--text-secondary))]">{k('billed.unit', { count: b.invoices })}</span>}
          </span>
        </span>
      </PulseSection>
      <PulseSection
        tone="red"
        label={k('owed.label')}
        value={OL ? '—' : p.money(o.owed)}
        unit={OL ? undefined : k('owed.unit', { count: o.owing, total: o.accounts })}
        action={p.accountsLink}
      >
        <StackBar label={ages.map((a) => `${k(`owed.${a.id}`)} ${p.money(a.value)}`).join(', ')} parts={ages.map((a) => ({ value: a.value, tone: a.tone }))} />
        {!OL && (
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
            {ages.filter((a) => a.value > 0).map((a) => <span key={a.id}>{k(`owed.${a.id}`)} <b className="tabular-nums text-[rgb(var(--text-primary))]">{p.short(a.value)}</b></span>)}
          </span>
        )}
      </PulseSection>
    </PulseBand>
  )
}
