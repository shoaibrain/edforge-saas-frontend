/**
 * The one hero band on Invoices: the year and the page's actions in its
 * header row; then what is still owed this year, what is late across the
 * school by age, and To fix (the drafts to issue). Every figure is the server's year
 * total (S4-08, L-19): owed and late from the owed model of the dashboard
 * summary (`outstanding`, `agingReport`), drafts from its `draftTotals`. The
 * list's server pages never feed the band, so a figure is never short.
 * Totals per month need a server total the list API does not give, so the
 * band has no month chart. The share collected is a whole percentage.
 */
import { Download, Plus, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Figure, PulseBand, PulseSection, PageActions, StackBar, TodoCards, YearChip, cn, type YearOption } from '@edforge/ui'
import type { OwedSummary } from '@edforge/finance-services'
import { type ActionsMenuItem } from '../../shared'
import type { InvoicesSearch } from '../../../lib/finance'

export interface InvoicesBandProps {
  /** The owed model of the year's dashboard summary; null while it loads. */
  owed: OwedSummary | null
  /** Drafts this year (the summary's `draftTotals.count`); null while it loads. */
  drafts: number | null
  years: readonly YearOption[]
  yearId: string
  yearName: string
  onYear: (yearId: string) => void
  search: InvoicesSearch
  onLate: () => void
  /** Put the drafts filter on, or take it off (`undefined`). */
  onFlag: (flag: 'drafts' | undefined) => void
  money: (amount: number) => string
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
  onTakePayment: () => void
  onBill: () => void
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
            <button type="button" className={cn(ACT, 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]')} onClick={onExport} aria-busy={exporting || undefined}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-blue-ink))] text-[rgb(var(--crayon-blue-soft))]')}>
                <Download className="h-4 w-4" aria-hidden="true" />
              </span>
              {k('actions.export')}
            </button>
          ),
        },
        {
          label: k('actions.takePayment'),
          icon: <Wallet className="h-4 w-4" aria-hidden="true" />,
          onSelect: onTakePayment,
          node: (
            <button type="button" className={cn(ACT, 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]')} onClick={onTakePayment}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--crayon-orange-soft))]')}>
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </span>
              {k('actions.takePayment')}
            </button>
          ),
        },
      ]}
      overflow={(more ?? []).map((m) => ({ label: m.label, icon: m.icon, danger: m.danger, onSelect: m.onClick }))}
      overflowLabel={k('actions.more')}
      primary={
        <button type="button" className={cn(ACT, 'max-lg:h-11 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]')} onClick={onBill}>
          <span className={cn(TILE, 'bg-[rgb(var(--action-primary-fg)/0.18)]')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </span>
          {k('actions.bill')}
        </button>
      }
    />
  )
}

export function InvoicesBand(p: InvoicesBandProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const o = p.owed?.ok ? p.owed : null
  const unknown = p.owed && !p.owed.ok ? t(`overviewPage.owedModel.${p.owed.reason}`) : undefined
  // A whole percentage: the owed model's rate is a raw ratio (23.37…).
  const rate = o && o.paidSoFar.rate !== null ? Math.round(o.paidSoFar.rate) : null
  const late = o?.late
  const ages = o
    ? [
        { id: '1-30' as const, label: k('late.age1'), tone: 'part' as const },
        { id: '31-60' as const, label: k('late.age2'), tone: 'red' as const },
        { id: '60+' as const, label: k('late.age60'), tone: 'red' as const },
      ].map((a) => ({ ...a, value: o.lateAges[a.id].amount }))
    : []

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
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('period.allYear', { year: p.yearName })}</b>
        </>
      }
    >
      <PulseSection
        tone="gold"
        label={k('owed.label', { year: p.yearName })}
        value={o ? <Figure name="owed" value={o.owed}>{p.money(o.owed)}</Figure> : '—'}
        unit={p.loading ? k('counting') : o ? k('owed.unit', { count: o.notDue.invoices + o.late.invoices }) : undefined}
        caption={p.loading ? undefined : unknown ?? (rate !== null ? k('owed.caption', { percent: rate }) : undefined)}
        action={
          <button type="button" className="font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={p.onMonthReport}>
            {k('due.report')} →
          </button>
        }
      >
        {o && rate !== null && (
          <StackBar
            label={k('owed.bar', { percent: rate })}
            parts={[
              { value: o.paidSoFar.collected, tone: 'done' },
              { value: Math.max(0, o.paidSoFar.billed - o.paidSoFar.collected), tone: 'part' },
            ]}
          />
        )}
      </PulseSection>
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
