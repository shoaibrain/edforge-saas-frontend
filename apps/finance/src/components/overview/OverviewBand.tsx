/**
 * The Overview band: the year (or a month, or today) on the school's month
 * chart, then three questions in order: did money come in, are this
 * period's bills being paid, and what is owed now and how late (the same
 * age bar as Student accounts, previous dues apart).
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { MonthStrip, MonthStripKey, PulseBand, PulseSection, StackBar, cn, type MonthStripMonth } from '@edforge/ui'
import { monthName, type CalendarKind, type PaymentMethod } from '../../lib/finance'
import type { AccountsBand } from '../billing/accounts-list/accounts-view'
import type { OverviewFigures, OverviewPeriod } from './overview-view'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'

// Shades of the one brand tint: the legend names each method.
const METHOD_TONE: Record<PaymentMethod, string> = {
  cash: 'bg-[rgb(var(--tint))]',
  bank_transfer: 'bg-[rgb(var(--tint)/0.6)]',
  cheque: 'bg-[rgb(var(--tint)/0.35)]',
  online: 'bg-[rgb(var(--text-tertiary))]',
}

export function OverviewBand(p: {
  figures: OverviewFigures
  owed: AccountsBand
  paidAhead: { amount: number; accounts: number }
  period: OverviewPeriod
  periodName: string
  calendar: CalendarKind
  lang: 'en' | 'ne'
  loading: boolean
  money: (n: number) => string
  short: (n: number) => string
  head: ReactNode
  onMonth: (key: string | null) => void
  accountsLink: ReactNode
}) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.${key}`, vals(o))
  const f = p.figures
  const m = f.moneyIn
  const b = f.billed
  const o = p.owed
  const L = p.loading
  const methods = (Object.keys(m.byMethod) as PaymentMethod[]).filter((x) => m.byMethod[x] > 0)
  const methodTotal = methods.reduce((n, x) => n + m.byMethod[x], 0)
  const months: MonthStripMonth[] = f.strip.map((s) => {
    const name = monthName(s.month, p.calendar, p.lang)
    return {
      key: s.key,
      label: name,
      series: [{ tone: 'gold', value: s.billed }, { tone: 'teal', value: s.paid }],
      value: s.billed > 0 ? p.short(s.billed) : '—',
      sub: s.billed > 0 ? `${num(s.percent)}%` : undefined,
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
    { id: 'previous', value: o.previous, tone: 'violet' as const },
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
          all={{ label: k('strip.allYear'), value: L ? '—' : p.short(f.year.billed), sub: `${num(f.year.percent)}%`, ariaLabel: k('strip.allAria', { billed: p.money(f.year.billed), pct: f.year.percent }) }}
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
        <span role="img" aria-label={methods.map((x) => `${k(`methods.${x}`)} ${p.money(m.byMethod[x])}`).join(', ') || k('in.none')} className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
          {methods.map((x) => <span key={x} className={cn('block h-full', METHOD_TONE[x])} style={{ flexGrow: m.byMethod[x], flexBasis: 0 }} />)}
        </span>
        {!L && methods.length > 0 && (
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
            {methods.map((x) => (
              <span key={x} className="inline-flex items-center gap-1.5">
                <i className={cn('inline-block h-2 w-2 rounded-sm', METHOD_TONE[x])} aria-hidden="true" />
                {k(`methods.${x}`)} {num(methodTotal > 0 ? Math.round((m.byMethod[x] / methodTotal) * 100) : 0)}%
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
              <b className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--background-primary))] text-sm font-bold tabular-nums text-[rgb(var(--text-primary))]">{num(b.percent)}%</b>
            </span>
          )}
          <span className="flex flex-col">
            <b className="text-3xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{L ? '—' : p.money(b.billed)}</b>
            {!L && <span className="text-sm text-[rgb(var(--text-secondary))]">{k('billed.unit', { count: b.invoices })}{b.discounts > 0 ? ` · ${k('billed.discounts', { amount: p.money(b.discounts) })}` : ''}</span>}
          </span>
        </span>
      </PulseSection>
      <PulseSection
        tone="red"
        label={k('owed.label')}
        value={L ? '—' : p.money(o.owed)}
        unit={L ? undefined : k('owed.unit', { count: o.owing, total: o.accounts })}
        action={p.accountsLink}
        caption={L || p.paidAhead.accounts === 0 ? undefined : k('owed.ahead', { amount: p.money(p.paidAhead.amount), count: p.paidAhead.accounts })}
      >
        <StackBar label={ages.map((a) => `${k(`owed.${a.id}`)} ${p.money(a.value)}`).join(', ')} parts={ages.map((a) => ({ value: a.value, tone: a.tone }))} />
        {!L && (
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
            {ages.filter((a) => a.value > 0).map((a) => <span key={a.id}>{k(`owed.${a.id}`)} <b className="tabular-nums text-[rgb(var(--text-primary))]">{p.short(a.value)}</b></span>)}
          </span>
        )}
      </PulseSection>
    </PulseBand>
  )
}
