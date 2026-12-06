/**
 * The one hero band on Invoices: the year, Due or Issued, the period and the
 * page's actions in its header row; the twelve months as an open chart; then
 * Due in the month, Late across the school, and the year's to-do flags.
 */
import { Download, Plus, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import {
  Flag,
  MonthStrip,
  MonthStripKey,
  PulseBand,
  PulseSection,
  StackBar,
  YearChip,
  Tabs,
  cn,
  type MonthStripMonth,
  type YearOption,
} from '@edforge/ui'
import { ActionsMenu, type ActionsMenuItem } from '../../shared'
import { monthName, monthShort, type CalendarKind, type InvoicesSearch, type MonthView } from '../../../lib/finance'
import type { InvoicesView } from './invoice-view'

export interface InvoicesBandProps {
  view: InvoicesView
  years: readonly YearOption[]
  yearId: string
  yearName: string
  onYear: (yearId: string) => void
  by: MonthView
  onBy: (by: MonthView) => void
  calendar: CalendarKind
  currentMonthKey: string
  search: InvoicesSearch
  onMonth: (key: string | null) => void
  onLate: () => void
  onFlag: (flag: NonNullable<InvoicesSearch['flag']>) => void
  sameFeeCount: number
  testCount: number
  money: (amount: number) => string
  /** Short form for the month chart, e.g. "NPR 10.4L". */
  short: (amount: number) => string
  onExport: () => void
  exporting: boolean
  onTakePayment: () => void
  onBill: () => void
  onMonthReport: () => void
  /** The head's ⋯ menu: pages that open from Invoices rather than the sidebar (S2-15). */
  more?: ActionsMenuItem[]
  /** The year is still loading: say so instead of "nothing late". */
  loading?: boolean
}

const ACT = 'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const TILE = 'grid h-7 w-7 place-items-center rounded-lg'

export function InvoicesBand(p: InvoicesBandProps) {
  const { t, i18n } = useTranslation('payments')
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const { view, calendar } = p
  const picked = view.picked
  const pickedName = picked ? `${monthName(picked.month, calendar, lang)} ${picked.month.year}` : ''
  const periodState = picked ? (picked.key === p.currentMonthKey ? k('period.inProgress') : picked.key < p.currentMonthKey ? k('period.closed') : k('period.notStarted')) : ''

  const months: MonthStripMonth[] = view.months.map((m) => {
    const name = monthName(m.month, calendar, lang)
    const billed = m.figures.billed
    return {
      key: m.key,
      label: monthShort(m.month, calendar, lang),
      series: [
        { tone: 'gold', value: billed },
        { tone: 'teal', value: m.figures.collected },
      ],
      value: billed > 0 ? p.short(billed) : '—',
      sub: billed > 0 ? `${m.percent}%` : undefined,
      now: m.key === p.currentMonthKey,
      later: m.key > p.currentMonthKey,
      ariaLabel: k(p.by === 'due' ? 'strip.aria' : 'strip.ariaIssued', { month: name, billed: p.money(billed), percent: m.percent }),
    }
  })

  const f = picked?.figures ?? view.year
  const pct = picked?.percent ?? view.year.percent
  const late = view.late

  return (
    <PulseBand
      label={k('band')}
      head={
        <>
          <YearChip
            years={p.years}
            value={p.yearId}
            onChange={p.onYear}
            labels={{ label: k('year.label'), current: k('year.current'), closed: k('year.closed'), change: (year, state) => k('year.change', { year, state }) }}
          />
          <Tabs
            variant="segmented"
            aria-label={k('view.label')}
            value={p.by}
            onChange={(v) => p.onBy(v as MonthView)}
            tabs={[
              { id: 'due', label: k('view.due') },
              { id: 'issued', label: k('view.issued') },
            ]}
          />
          <span>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{picked ? pickedName : k('period.allYear', { year: p.yearName })}</b>
            {periodState && ` · ${periodState}`}
          </span>
          <span className="flex-1" />
          <span className="flex items-center gap-2" role="group" aria-label={k('actions.export')}>
            <button type="button" className={cn(ACT, 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]')} onClick={p.onExport} aria-busy={p.exporting || undefined}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-blue-ink))] text-[rgb(var(--crayon-blue-soft))]')}>
                <Download className="h-4 w-4" aria-hidden="true" />
              </span>
              {k('actions.export')}
            </button>
            <button type="button" className={cn(ACT, 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]')} onClick={p.onTakePayment}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--crayon-orange-soft))]')}>
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </span>
              {k('actions.takePayment')}
            </button>
            <button type="button" className={cn(ACT, 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]')} onClick={p.onBill}>
              <span className={cn(TILE, 'bg-[rgb(var(--action-primary-fg)/0.18)]')}>
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              {k('actions.bill')}
            </button>
          </span>
          {p.more && <ActionsMenu items={p.more} label={k('actions.more')} />}
        </>
      }
      lead={
        <MonthStrip
          months={months}
          value={picked?.key ?? null}
          onChange={p.onMonth}
          label={p.by === 'due' ? k('strip.label') : k('strip.labelIssued')}
          nowLabel={k('strip.now')}
          all={{
            label: k('strip.allYear'),
            value: p.short(view.year.billed),
            sub: `${view.year.percent}%`,
            ariaLabel: k('strip.allAria', { billed: p.money(view.year.billed), percent: view.year.percent }),
          }}
          legend={
            <>
              <MonthStripKey tone="gold">{p.by === 'due' ? k('strip.fallsDue') : k('strip.issuedKey')}</MonthStripKey>
              <MonthStripKey tone="teal">{k('strip.collected')}</MonthStripKey>
              <span>{k('strip.percent')}</span>
            </>
          }
        />
      }
    >
      <PulseSection
        tone="gold"
        label={picked ? k(p.by === 'due' ? 'due.label' : 'due.labelIssued', { month: monthName(picked.month, calendar, lang) }) : k('due.labelYear', { year: p.yearName })}
        value={p.money(f.billed)}
        unit={
          p.loading ? k('counting') : <>
            {k('due.unit', { count: f.billedCount })}
            {f.draftCount > 0 && ` · ${k('due.drafts', { count: f.draftCount })}`}
          </>
        }
        caption={p.loading ? undefined : k('due.caption', { collected: p.money(f.collected), percent: pct, owed: p.money(f.owed) })}
        action={
          <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onMonthReport}>
            {k('due.report')} →
          </button>
        }
      >
        <StackBar
          label={k('due.bar', { percent: pct })}
          parts={[
            { value: f.collected, tone: 'done' },
            { value: f.owed, tone: 'part' },
          ]}
        />
      </PulseSection>
      <PulseSection
        tone="red"
        label={k('late.label')}
        value={late.count > 0 ? p.money(late.owed) : undefined}
        unit={p.loading ? k('counting') : late.count > 0 ? k('late.unit', { count: late.count }) : k('late.none')}
        action={
          late.count > 0 ? (
            <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onLate}>
              {k('late.show')} →
            </button>
          ) : undefined
        }
      >
        {late.count > 0 && (
          <>
            <StackBar
              label={k('late.bar')}
              parts={[
                { value: late.byAge['1-30'], tone: 'part' },
                { value: late.byAge['31-60'] + late.byAge['61-90'], tone: 'red' },
                { value: late.byAge['90+'], tone: 'red' },
              ]}
            />
            <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
              <span>{k('late.age1')} {p.money(late.byAge['1-30'])}</span>
              <span>{k('late.age2')} {p.money(late.byAge['31-60'])}</span>
              <span>{k('late.age3')} {p.money(late.byAge['61-90'])}</span>
              <span>{k('late.age4')} {p.money(late.byAge['90+'])}</span>
            </span>
          </>
        )}
      </PulseSection>
      <PulseSection tone="orange" label={k('todo.label')} caption={p.loading ? k('counting') : view.drafts + p.sameFeeCount + p.testCount > 0 ? k('todo.caption') : k('todo.none')}>
        <span className="flex flex-wrap gap-2" role="group" aria-label={k('todo.label')}>
          {view.drafts > 0 && <Flag tone="blue" count={view.drafts} label={k('todo.drafts')} pressed={p.search.flag === 'drafts'} onClick={() => p.onFlag('drafts')} />}
          {p.sameFeeCount > 0 && <Flag tone="gold" count={p.sameFeeCount} label={k('todo.sameFee', { count: p.sameFeeCount })} pressed={p.search.flag === 'same_fee'} onClick={() => p.onFlag('same_fee')} />}
          {p.testCount > 0 && <Flag tone="violet" count={p.testCount} label={k('todo.test')} pressed={p.search.flag === 'test'} onClick={() => p.onFlag('test')} />}
        </span>
      </PulseSection>
    </PulseBand>
  )
}
