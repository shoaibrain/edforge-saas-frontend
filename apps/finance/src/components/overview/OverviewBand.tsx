/**
 * The Overview band: the year (or a month, or today) on the school's month
 * chart, then three questions in order: did money come in, are this
 * period's bills being paid, and what is owed now and how late (the owed
 * model, the same figures and age bar as Student accounts, previous dues
 * apart). A figure no summary gives yet shows a dash, never a zero.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Figure, MonthStrip, MonthStripKey, PulseBand, PulseSection, StackBar, type MonthStripMonth } from '@edforge/ui'
import type { OwedSummary } from '@edforge/finance-services'
import { monthName, monthShort, type CalendarKind, type PaymentMethod } from '../../lib/finance'
import type { OverviewFigures, OverviewPeriod } from './overview-view'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'

export function OverviewBand(p: {
  figures: OverviewFigures
  /** The owed model (`owedSummary` of the year's summary); null until it is in. */
  owed: OwedSummary | null
  /** Accounts that owe, of all accounts (the accounts summary); null when it is not in or is partial. */
  accounts: { owing: number; total: number } | null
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
  const o = p.owed?.ok ? p.owed : null
  const L = p.loading
  const byMethod = m?.byMethod ?? null
  const methods = byMethod ? (Object.keys(byMethod) as PaymentMethod[]).filter((x) => byMethod[x] > 0) : []
  const methodTotal = byMethod ? methods.reduce((n, x) => n + byMethod[x], 0) : 0
  const months: MonthStripMonth[] = f.strip.map((s) => {
    const name = monthName(s.month, p.calendar, p.lang)
    const known = s.billed !== null && s.paid !== null
    return {
      key: s.key,
      label: monthShort(s.month, p.calendar, p.lang),
      series: known ? [{ tone: 'gold', value: s.billed as number }, { tone: 'teal', value: s.paid as number }] : [],
      value: known && (s.billed as number) > 0 ? p.short(s.billed as number) : '—',
      sub: known && (s.billed as number) > 0 ? `${num(s.percent)}%` : undefined,
      now: s.key === f.currentKey,
      later: s.key > f.currentKey,
      ariaLabel: s.key > f.currentKey ? k('strip.later', { month: name }) : known ? k('strip.aria', { month: name, billed: p.money(s.billed as number), pct: s.percent }) : name,
    }
  })
  const ages = o
    ? [
        { id: 'notDue', value: o.notDue.amount, tone: 'rest' as const },
        { id: 'd1_30', value: o.lateAges['1-30'].amount, tone: 'part' as const },
        { id: 'd31_60', value: o.lateAges['31-60'].amount, tone: 'part' as const },
        { id: 'd60plus', value: o.lateAges['60+'].amount, tone: 'red' as const },
        { id: 'previous', value: o.previousDues?.amount ?? 0, tone: 'violet' as const },
      ]
    : []
  const previousDues = o?.previousDues ?? null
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
          all={f.year ? { label: k('strip.allYear'), value: L ? '—' : p.short(f.year.billed), sub: `${num(f.year.percent)}%`, ariaLabel: k('strip.allAria', { billed: p.money(f.year.billed), pct: f.year.percent }) } : { label: k('strip.allYear'), value: '—', ariaLabel: k('strip.allYear') }}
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
        value={L || !m ? '—' : p.money(m.amount)}
        unit={L || !m ? undefined : k('in.unit', { count: m.payments })}
        caption={L || !byMethod ? undefined : byMethod.cheque > 0 ? k('in.cheques') : undefined}
      >
        {!L && byMethod && methods.length > 0 && (
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
            {methods.map((x) => (
              <span key={x} className="inline-flex items-center gap-1.5">
                {k(`methods.${x}`)} {num(methodTotal > 0 ? Math.round((byMethod[x] / methodTotal) * 100) : 0)}%
              </span>
            ))}
          </span>
        )}
      </PulseSection>
      <PulseSection
        tone="gold"
        label={k('billed.label', { period: p.periodName })}
        caption={L || !b ? undefined : p.period.kind === 'today' && b.billed === 0 ? k('billed.noneToday') : b.billed > 0 ? k('billed.caption', { pct: b.percent }) : k('billed.none')}
      >
        <span className="flex items-center gap-3">
          {!L && b && b.billed > 0 && (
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
            <b className="text-3xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{L || !b ? '—' : p.money(b.billed)}</b>
            {!L && b && b.invoices !== null && <span className="text-sm text-[rgb(var(--text-secondary))]">{k('billed.unit', { count: b.invoices })}</span>}
          </span>
        </span>
      </PulseSection>
      <PulseSection
        tone="red"
        label={k('owed.label')}
        value={L || !o ? '—' : <Figure name="owed" value={o.owed}>{p.money(o.owed)}</Figure>}
        unit={L || !o || !p.accounts ? undefined : k('owed.unit', { count: p.accounts.owing, total: p.accounts.total })}
        action={p.accountsLink}
        caption={L || !p.owed || p.owed.ok ? undefined : t(`overviewPage.owedModel.${p.owed.reason}`)}
      >
        {o && <StackBar label={ages.map((a) => `${k(`owed.${a.id}`)} ${p.money(a.value)}`).join(', ')} parts={ages.map((a) => ({ value: a.value, tone: a.tone }))} />}
        {!L && o && (
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
            {ages.filter((a) => a.value > 0).map((a) => <span key={a.id}>{k(`owed.${a.id}`)} <b className="tabular-nums text-[rgb(var(--text-primary))]">{p.short(a.value)}</b></span>)}
          </span>
        )}
        {!L && previousDues && (
          <span className="text-xs text-[rgb(var(--text-secondary))]">
            {previousDues.accounts === undefined
              ? k('owed.previousDuesAmount', { amount: p.money(previousDues.amount) })
              : k('owed.previousDues', { amount: p.money(previousDues.amount), count: previousDues.accounts })}
          </span>
        )}
      </PulseSection>
    </PulseBand>
  )
}
