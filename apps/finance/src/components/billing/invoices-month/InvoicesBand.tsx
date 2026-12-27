/**
 * The one hero band on Invoices: the year, Due or Issued and the period in
 * its header row; the year's months as an open chart; then what is still
 * owed this year (or the picked month's figures), what is late across the
 * school by age, and To fix (the drafts to issue).
 *
 * Owed and late come from the owed model of the year's dashboard summary
 * (`outstanding`, `agingReport`), drafts from its `draftTotals` (S4-08,
 * L-19). The months come from the server's invoice totals
 * (`invoices/totals`, `byMonth` by due or issue month in the school's
 * calendar); with no totals, or partial ones, there is no month chart. The
 * list's server pages never feed the band, so a figure is never short.
 */
import { Download, Plus, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import {
  Figure,
  MonthStrip,
  MonthStripKey,
  PulseBand,
  PulseSection,
  PageActions,
  StackBar,
  Tabs,
  TodoCards,
  YearChip,
  cn,
  type MonthStripMonth,
  type YearOption,
} from '@edforge/ui'
import type { OwedSummary } from '@edforge/finance-services'
import { type ActionsMenuItem } from '../../shared'
import { collectedPercent, monthName, monthShort, percentLabel, type InvoicesSearch, type MonthView } from '../../../lib/finance'
import { allYearFigures, type BandMonths } from './invoice-view'

export interface InvoicesBandProps {
  /** The owed model of the year's dashboard summary; null while it loads. */
  owed: OwedSummary | null
  /** Drafts this year (the summary's `draftTotals.count`); null while it loads. */
  drafts: number | null
  /** The months from the invoice totals; null while they load or when they are missing or partial. */
  months: BandMonths | null
  years: readonly YearOption[]
  yearId: string
  yearName: string
  onYear: (yearId: string) => void
  by: MonthView
  onBy: (by: MonthView) => void
  /** The school's month today, e.g. "2083-08". */
  currentMonthKey: string
  search: InvoicesSearch
  onMonth: (key: string | null) => void
  onLate: () => void
  /** Put the drafts filter on, or take it off (`undefined`). */
  onFlag: (flag: 'drafts' | undefined) => void
  money: (amount: number) => string
  /** Short form for the month chart, e.g. "NPR 10.4L". */
  short: (amount: number) => string
  onMonthReport: () => void
  /** The summary is still loading: say so instead of "nothing late". */
  loading?: boolean
}

const ACT = 'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const TILE = 'grid h-7 w-7 place-items-center rounded-lg'

/**
 * The Invoices page head's actions (S7-03 / S7-08): Export and Take a payment
 * beside Bill students from 1024 px, behind More on a tablet; the ⋯ menu
 * holds the pages that open from Invoices rather than the sidebar (S2-15).
 */
export function InvoicesActions({ onExport, exporting, onTakePayment, onBill, more }: {
  onExport: () => void
  exporting: boolean
  onTakePayment?: () => void
  onBill?: () => void
  more?: ActionsMenuItem[]
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  return (
    <PageActions
      secondary={[
        {
          label: k('actions.export'),
          icon: <Download className="h-4 w-4" aria-hidden="true" />,
          onSelect: onExport,
          node: (
            <button type="button" className={cn(ACT, 'bg-[rgb(var(--area-finance-soft))] text-[rgb(var(--area-finance-ink))]')} onClick={onExport} aria-busy={exporting || undefined}>
              <span className={cn(TILE, 'bg-[rgb(var(--area-finance-ink))] text-[rgb(var(--area-finance-soft))]')}>
                <Download className="h-4 w-4" aria-hidden="true" />
              </span>
              {k('actions.export')}
            </button>
          ),
        },
        ...(onTakePayment
          ? [
            {
              label: k('actions.takePayment'),
              icon: <Wallet className="h-4 w-4" aria-hidden="true" />,
              onSelect: onTakePayment,
              node: (
                <button type="button" className={cn(ACT, 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]')} onClick={onTakePayment}>
                  <span className={cn(TILE, 'bg-[rgb(var(--state-warning-fg))] text-[rgb(var(--state-warning-bg))]')}>
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                  </span>
                  {k('actions.takePayment')}
                </button>
              ),
            },
            ]
          : []),
      ]}
      overflow={(more ?? []).map((m) => ({ label: m.label, icon: m.icon, danger: m.danger, onSelect: m.onClick }))}
      overflowLabel={k('actions.more')}
      primary={
        onBill && (
          <button type="button" className={cn(ACT, 'max-lg:h-11 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')} onClick={onBill}>
            <span className={cn(TILE, 'bg-[rgb(var(--on-tint)/0.18)]')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
            </span>
            {k('actions.bill')}
          </button>
        )
      }
    />
  )
}

export function InvoicesBand(p: InvoicesBandProps) {
  const { t, i18n } = useTranslation('payments')
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const o = p.owed?.ok ? p.owed : null
  const unknown = p.owed && !p.owed.ok ? t(`overviewPage.owedModel.${p.owed.reason}`) : undefined
  const rate = o?.paidSoFar.rate ?? null
  // "2.7% of the year's billing collected": one decimal, never the raw ratio, Nepali digits under ne (#976 QA P2).
  const percent = rate !== null ? percentLabel(rate, i18n.language) : null
  const late = o?.late
  const ages = o
    ? [
        { id: '1-30' as const, label: k('late.age1'), tone: 'part' as const },
        { id: '31-60' as const, label: k('late.age2'), tone: 'red' as const },
        { id: '60+' as const, label: k('late.age60'), tone: 'red' as const },
      ].map((a) => ({ ...a, value: o.lateAges[a.id].amount }))
    : []

  const m = p.months
  const pickKey = p.search.month && p.search.month !== 'all' ? p.search.month : null
  const picked = m && pickKey ? (m.months.find((x) => x.key === pickKey) ?? null) : null
  const pickedName = picked && m ? `${monthName(picked.month, m.calendar, lang)} ${picked.month.year}` : ''
  const periodState = picked ? (picked.key === p.currentMonthKey ? k('period.inProgress') : picked.key < p.currentMonthKey ? k('period.closed') : k('period.notStarted')) : ''
  const strip: MonthStripMonth[] = m
    ? m.months.map((x) => {
        const billed = x.figures.billed
        const percent = collectedPercent(x.figures)
        return {
          key: x.key,
          label: monthShort(x.month, m.calendar, lang),
          series: [
            { tone: 'gold', value: billed },
            { tone: 'teal', value: x.figures.collected },
          ],
          // One line from 1024 px: a wrapped "NPR / 61.0L" pushes the list below the fold.
          value: billed > 0 ? <span className="lg:whitespace-nowrap">{p.short(billed)}</span> : '—',
          sub: billed > 0 ? `${percent}%` : undefined,
          now: x.key === p.currentMonthKey,
          later: x.key > p.currentMonthKey,
          ariaLabel: k(p.by === 'due' ? 'strip.aria' : 'strip.ariaIssued', { month: monthName(x.month, m.calendar, lang), billed: p.money(billed), percent }),
        }
      })
    : []
  const allYear = m ? allYearFigures(m.year, o) : null
  const f = picked?.figures
  const pct = f ? collectedPercent(f) : 0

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
            onChange={(v) => p.onBy(v === 'issued' ? 'issued' : 'due')}
            tabs={[
              { id: 'due', label: k('view.due') },
              { id: 'issued', label: k('view.issued') },
            ]}
          />
          <span>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{picked ? pickedName : k('period.allYear', { year: p.yearName })}</b>
            {periodState && ` · ${periodState}`}
          </span>
          {/* The strip's colour key sits in the head row, so the strip costs no extra line. */}
          {m && (
            <span className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
              <MonthStripKey tone="gold">{p.by === 'due' ? k('strip.fallsDue') : k('strip.issuedKey')}</MonthStripKey>
              <MonthStripKey tone="teal">{k('strip.collected')}</MonthStripKey>
              <span>{k('strip.percent')}</span>
              <span>{k('strip.monthsNote')}</span>
            </span>
          )}
        </>
      }
      lead={
        m ? (
          <MonthStrip
            // Tighter than the kit's own padding, so the first row of the list stays above the fold at 1280×800.
            className="pb-1 pt-0"
            months={strip}
            value={picked?.key ?? null}
            onChange={p.onMonth}
            label={p.by === 'due' ? k('strip.label') : k('strip.labelIssued')}
            nowLabel={k('strip.now')}
            all={{
              label: k('strip.allYear'),
              value: <span className="lg:whitespace-nowrap">{p.short(allYear!.billed)}</span>,
              sub: `${allYear!.percent}%`,
              ariaLabel: k('strip.allAria', { billed: p.money(allYear!.billed), percent: allYear!.percent }),
            }}
          />
        ) : undefined
      }
    >
      {picked && f && m ? (
        <PulseSection
          tone="gold"
          label={k(p.by === 'due' ? 'due.label' : 'due.labelIssued', { month: monthName(picked.month, m.calendar, lang) })}
          value={p.money(f.billed)}
          unit={k('due.invoices', { count: f.count })}
          caption={k('due.caption', { collected: p.money(f.collected), percent: pct, owed: p.money(f.owed) })}
          action={
            <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onMonthReport}>
              {k('due.report')} →
            </button>
          }
        >
          {f.billed > 0 && (
            <StackBar
              label={k('due.bar', { percent: pct })}
              parts={[
                { value: f.collected, tone: 'done' },
                { value: Math.max(0, f.billed - f.collected), tone: 'part' },
              ]}
            />
          )}
        </PulseSection>
      ) : (
        <PulseSection
          tone="gold"
          label={k('owed.label', { year: p.yearName })}
          value={o ? <Figure name="owed" value={o.owed}>{p.money(o.owed)}</Figure> : '—'}
          unit={p.loading ? k('counting') : o ? k('owed.unit', { count: o.notDue.invoices + o.late.invoices }) : undefined}
          caption={p.loading ? undefined : unknown ?? (rate !== null ? k('owed.caption', { percent }) : undefined)}
          action={
            <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onMonthReport}>
              {k('due.report')} →
            </button>
          }
        >
          {o && rate !== null && (
            <StackBar
              label={k('owed.bar', { percent })}
              parts={[
                { value: o.paidSoFar.collected, tone: 'done' },
                { value: Math.max(0, o.paidSoFar.billed - o.paidSoFar.collected), tone: 'part' },
              ]}
            />
          )}
        </PulseSection>
      )}
      <PulseSection
        tone="red"
        label={k('late.label')}
        value={late && late.invoices > 0 ? <Figure name="late" value={late.amount}>{p.money(late.amount)}</Figure> : o ? undefined : '—'}
        unit={p.loading ? k('counting') : late ? (late.invoices > 0 ? k('late.unit', { count: late.invoices }) : k('late.none')) : undefined}
        action={
          late && late.invoices > 0 ? (
            <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onLate}>
              {k('late.show')} →
            </button>
          ) : undefined
        }
      >
        {late && late.invoices > 0 && (
          <>
            <StackBar label={k('late.bar')} parts={ages.map((a) => ({ value: a.value, tone: a.tone }))} />
            <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
              {ages.map((a) => <span key={a.id}>{a.label} {p.money(a.value)}</span>)}
            </span>
          </>
        )}
      </PulseSection>
      <TodoCards
        variant="fix"
        active={{ flag: p.search.flag }}
        onApply={(_key, value) => p.onFlag(value === 'drafts' ? 'drafts' : undefined)}
        items={[{ id: 'drafts', tone: 'blue', count: p.loading ? undefined : p.drafts, label: k('todo.drafts'), filter: { key: 'flag', value: 'drafts' } }]}
      />
    </PulseBand>
  )
}
