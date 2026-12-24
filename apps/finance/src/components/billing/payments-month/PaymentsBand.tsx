/**
 * The one hero band on Payments: the year, the period and the page actions;
 * the twelve months as cash, bank and cheque; then Collected in the month,
 * Cash in the drawer today, and the month's To fix flags. "All year" and
 * Collected are the server's totals; the months, the method split, the
 * drawer and the flags are counted from the loaded payments. Each To fix
 * flag (paid twice?, part refunded, voided) filters the list through `flag=`.
 */
import { Download, FilePlus2, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { MonthStrip, MonthStripKey, PageActions, PulseBand, PulseSection, TodoCards, YearChip, cn, type MonthStripMonth, type YearOption } from '@edforge/ui'
import { monthName, monthShort, type CalendarKind, type PaymentsSearch } from '../../../lib/finance'
import type { PaymentsView } from './payment-view'

export interface ServerReceived {
  /** The year's months; undefined while loading. */
  year?: { net: number; count: number; refundedCount?: number }
  /** The period on screen: the picked month, or the year; undefined while loading. */
  period?: { net: number; count: number; refundedCount?: number }
  failed: boolean
  onRetry: () => void
}

export interface PaymentsBandProps {
  view: PaymentsView
  received: ServerReceived
  years: readonly YearOption[]
  yearId: string
  yearName: string
  onYear: (yearId: string) => void
  calendar: CalendarKind
  currentMonthKey: string
  search: PaymentsSearch
  onMonth: (key: string | null) => void
  /** Put a To fix filter on, or take it off (`undefined`). */
  onFlag: (flag: PaymentsSearch['flag']) => void
  money: (amount: number) => string
  short: (amount: number) => string
  onMonthReport: () => void
  onCloseDay: () => void
  /** Payments are still loading: the To fix counts are not known yet, so no flag shows. */
  loading?: boolean
}

const ACT = 'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const TILE = 'grid h-7 w-7 place-items-center rounded-lg'
const LINK = 'font-semibold text-[rgb(var(--text-primary))] hover:underline'

/**
 * The Payments page head's actions (S7-03 / S7-08): Export and Bill students
 * beside Take a payment from 1024 px, behind More on a tablet.
 */
/** Without `onExport` and `onBill` (the counter before its first payment) only Take payment stands. */
export function PaymentsActions({ onExport, exporting = false, onBill, onTakePayment }: { onExport?: () => void; exporting?: boolean; onBill?: () => void; onTakePayment: () => void }) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsMonth.${key}`, o)
  return (
    <PageActions
      secondary={[
        ...(onExport
          ? [
              {
                label: k('actions.export'),
                icon: <Download className="h-4 w-4" aria-hidden="true" />,
                onSelect: onExport,
                node: (
                  <button type="button" className={cn(ACT, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]')} onClick={onExport} aria-busy={exporting || undefined}>
                    <span className={cn(TILE, 'bg-[rgb(var(--text-secondary))] text-[rgb(var(--background-primary))]')}>
                      <Download className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {k('actions.export')}
                  </button>
                ),
              },
            ]
          : []),
        ...(onBill
          ? [
              {
                label: k('actions.bill'),
                icon: <FilePlus2 className="h-4 w-4" aria-hidden="true" />,
                onSelect: onBill,
                node: (
                  <button type="button" className={cn(ACT, 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]')} onClick={onBill}>
                    <span className={cn(TILE, 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')}>
                      <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {k('actions.bill')}
                  </button>
                ),
              },
            ]
          : []),
      ]}
      primary={
        <button type="button" className={cn(ACT, 'max-lg:h-11 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')} onClick={onTakePayment}>
          <span className={cn(TILE, 'bg-[rgb(var(--on-tint)/0.18)]')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </span>
          {k('actions.takePayment')}
        </button>
      }
    />
  )
}

/** A share bar in the method hues: cash orange, bank blue, cheque violet, online teal. */
function MethodBar({ parts, label }: { parts: { value: number; cls: string }[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  return (
    <span {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
      {total > 0 && parts.filter((p) => p.value > 0).map((p, i) => <span key={i} className={cn('block h-full', p.cls)} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
    </span>
  )
}

export function PaymentsBand(p: PaymentsBandProps) {
  const { t, i18n } = useTranslation('payments')
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const k = (key: string, opts?: Record<string, unknown>) => t(`paymentsMonth.${key}`, opts)
  const { view, calendar } = p
  const picked = view.picked
  const name = picked ? monthName(picked.month, calendar, lang) : ''
  const state = picked ? (picked.key === p.currentMonthKey ? k('period.inProgress') : picked.key < p.currentMonthKey ? k('period.closed') : k('period.notStarted')) : ''
  const totals = picked?.totals ?? view.year
  const { year, period } = p.received
  const retry = (
    <button type="button" className={LINK} onClick={p.received.onRetry}>
      {k('error.retry')}
    </button>
  )

  const months: MonthStripMonth[] = view.months.map((m) => {
    const label = monthName(m.month, calendar, lang)
    return {
      key: m.key,
      label: monthShort(m.month, calendar, lang),
      series: [
        { tone: 'orange', value: m.totals.cash },
        { tone: 'blue', value: m.totals.bank_transfer },
        { tone: 'violet', value: m.totals.cheque },
        { tone: 'teal', value: m.totals.online },
      ],
      value: m.totals.kept > 0 ? p.short(m.totals.kept) : '—',
      sub: m.totals.count > 0 ? String(m.totals.count) : undefined,
      now: m.key === p.currentMonthKey,
      later: m.key > p.currentMonthKey,
      ariaLabel: k('strip.aria', { month: label, kept: p.money(m.totals.kept), count: m.totals.count }),
    }
  })

  return (
    <PulseBand
      label={k('band')}
      head={
        <>
          <YearChip
            years={p.years}
            value={p.yearId}
            onChange={p.onYear}
            labels={{ label: t('invoicesMonth.year.label'), current: t('invoicesMonth.year.current'), closed: t('invoicesMonth.year.closed'), change: (year, s) => t('invoicesMonth.year.change', { year, state: s }) }}
          />
          <span>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{picked ? `${name} ${picked.month.year}` : k('period.allYear', { year: p.yearName })}</b>
            {state && ` · ${state}`}
          </span>
        </>
      }
      lead={
        <MonthStrip
          // Tighter than the kit's own padding, so the first row of the list stays above the fold at 1280×800.
          className="pb-1 pt-0"
          months={months}
          value={picked?.key ?? null}
          onChange={p.onMonth}
          label={k('strip.label')}
          nowLabel={k('strip.now')}
          all={{
            label: year?.refundedCount ? k('strip.allYearIncludingRefunded') : k('strip.allYear'),
            value: year ? p.short(year.net) : '—',
            sub: year ? String(year.count) : undefined,
            ariaLabel: year ? k('strip.allAria', { kept: p.money(year.net), count: year.count }) : `${k('strip.allYear')}: ${p.received.failed ? k('totals.failed') : k('counting')}`,
          }}
          legend={
            <>
              <MonthStripKey tone="orange">{k('strip.cash')}</MonthStripKey>
              <MonthStripKey tone="blue">{k('strip.bank')}</MonthStripKey>
              <MonthStripKey tone="violet">{k('strip.cheque')}</MonthStripKey>
              {view.year.online > 0 && <MonthStripKey tone="teal">{k('strip.online')}</MonthStripKey>}
              <span>{k('strip.count')}</span>
              <span>{k('strip.receivedHint')}</span>
            </>
          }
        />
      }
    >
      <PulseSection
        tone="teal"
        label={picked ? k('collected.label', { month: name }) : k('collected.labelYear', { year: p.yearName })}
        value={period ? p.money(period.net) : '—'}
        unit={
          period
            ? period.refundedCount
              ? k('collected.unitWithRefunded', { count: period.count, refunded: period.refundedCount })
              : k('collected.unit', { count: period.count })
            : p.received.failed
              ? <>{k('totals.failed')} {retry}</>
              : k('counting')
        }
        caption={k('collected.caption', { cash: p.money(totals.cash), bank: p.money(totals.bank_transfer), cheque: p.money(totals.cheque) })}
        action={
          <button type="button" className={LINK} onClick={p.onMonthReport}>
            {k('collected.report')} →
          </button>
        }
      >
        <MethodBar
          label={k('collected.bar')}
          parts={[
            { value: totals.cash, cls: 'bg-[rgb(var(--tint))]' },
            { value: totals.bank_transfer, cls: 'bg-[rgb(var(--tint)/0.6)]' },
            { value: totals.cheque, cls: 'bg-[rgb(var(--tint)/0.35)]' },
            { value: totals.online, cls: 'bg-[rgb(var(--text-tertiary))]' },
          ]}
        />
      </PulseSection>
      <PulseSection
        tone="orange"
        label={view.drawer.inDrawer < 0 ? k('drawer.labelOut') : k('drawer.label')}
        value={p.money(Math.abs(view.drawer.inDrawer))}
        unit={k('drawer.unit', { cashIn: p.money(view.drawer.cashIn), refunded: p.money(view.drawer.cashRefunded) })}
        caption={`${k('drawer.caption', { count: view.todayCount })}${view.todayOtherMethods > 0 ? ` · ${k('drawer.other', { amount: p.money(view.todayOtherMethods) })}` : ''}`}
        action={
          <button type="button" className={LINK} onClick={p.onCloseDay}>
            {k('drawer.close')} →
          </button>
        }
      />
      <TodoCards
        variant="fix"
        label={k('fix.label', { scope: picked ? name : p.yearName })}
        active={{ flag: p.search.flag }}
        onApply={(_key, value) => p.onFlag(value as PaymentsSearch['flag'])}
        items={[
          { id: 'twice', tone: 'gold', count: p.loading ? undefined : view.twicePairs, label: k('fix.twice'), filter: { key: 'flag', value: 'twice' } },
          { id: 'refunded', tone: 'blue', count: p.loading ? undefined : view.partRefunded, label: k('fix.refunded'), filter: { key: 'flag', value: 'refunded' } },
          { id: 'voided', tone: 'violet', count: p.loading ? undefined : view.voided, label: k('fix.voided'), filter: { key: 'flag', value: 'voided' } },
        ]}
      />
    </PulseBand>
  )
}
