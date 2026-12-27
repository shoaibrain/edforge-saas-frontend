/**
 * The price sheet: what a child in each grade pays, fee by fee, per year,
 * term or month, with the total every child pays. Recurring fees split
 * evenly; yearly and one-off fees keep their whole amount ("600 / year").
 * Transport is opt-in and stays out of the totals; a grade with no tuition
 * shows red. "Print fee schedule" opens the same sheet as a page to print
 * for families.
 */
import { useTranslation } from '@edforge/i18n'
import { Tabs, cn } from '@edforge/ui'
import { perBill, type SheetCell, type SheetPer } from '../../../lib/finance'
import { GROUP_TONE, type FeesView } from './fees-view'
import { sheetModel } from './fee-sheet'

const TH = 'px-2.5 py-2 text-right text-xs font-bold text-[rgb(var(--text-tertiary))]'

export function FeesSheet({ view, grades, per, onPer, gradeLabel, money, selectedGrade, onPrint }: {
  view: FeesView
  grades: readonly string[]
  per: SheetPer
  onPer: (p: SheetPer) => void
  gradeLabel: (g: string) => string
  money: (n: number) => string
  selectedGrade?: string
  onPrint: () => void
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.${key}`, o)
  const model = sheetModel(view, grades, per, (e) => `${money(perBill(e.fee))} ${k(`per.${e.fee.frequency}`)}`)
  const noTuition = new Set(view.flags.noTuition)
  const cell = (c: SheetCell | null) => (c === null ? '—' : c.quarter ? k('sheet.perQuarter', { amount: money(c.amount) }) : c.whole ? k('sheet.perYear', { amount: money(c.amount) }) : money(c.amount))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          variant="segmented"
          aria-label={k('sheet.per')}
          value={per}
          onChange={(v) => onPer(v as SheetPer)}
          tabs={[{ id: 'year', label: k('sheet.year') }, { id: 'term', label: k('sheet.term') }, { id: 'month', label: k('sheet.month') }]}
        />
        <span className="flex items-center gap-3 text-xs text-[rgb(var(--text-tertiary))]">
          {k('sheet.caption')}
          <button type="button" onClick={onPrint} className="rounded-lg border border-[rgb(var(--border-primary)/0.6)] px-3 py-1.5 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">{k('sheet.print')}</button>
        </span>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
        <table className="w-full min-w-max text-sm">
          <caption className="sr-only">{k('sheet.title')}</caption>
          <thead className="border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
            <tr>
              <th scope="col" className={cn(TH, 'sticky left-0 bg-[rgb(var(--background-primary))] text-left')}>{k('table.fee')}</th>
              {grades.map((g) => <th key={g} scope="col" className={cn(TH, selectedGrade === g && 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]')}>{gradeLabel(g)}</th>)}
            </tr>
          </thead>
          {model.groups.map((g) => (
            <tbody key={g.group} className="divide-y divide-[rgb(var(--border-secondary))] border-t border-[rgb(var(--border-secondary))]">
              <tr className="bg-[rgb(var(--background-primary))]">
                <th scope="colgroup" colSpan={grades.length + 1} className="px-2.5 py-1.5 text-left text-xs font-semibold text-[rgb(var(--text-secondary))]">
                  <span className="inline-flex items-center gap-2">
                    <i className={cn('inline-block h-2 w-2 rounded-sm', GROUP_TONE[g.group as keyof typeof GROUP_TONE])} aria-hidden="true" />
                    {k(`groups.${g.group}`)}{g.optIn ? ` · ${k('sheet.optIn')}` : ''}
                  </span>
                </th>
              </tr>
              {g.rows.map((r, ri) => (
                <tr key={r.name}>
                  <th scope="row" className="sticky left-0 bg-[rgb(var(--background-secondary))] px-2.5 py-2 text-left font-medium text-[rgb(var(--text-primary))]">
                    {r.name}
                    <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">{r.per}{r.optIn ? ` · ${k('sheet.optIn')}` : ''}</span>
                  </th>
                  {r.cells.map((c, i) => {
                    const gap = c === null && g.group === 'tuition' && ri === 0 && noTuition.has(grades[i])
                    return (
                      <td key={grades[i]} className={cn('whitespace-nowrap px-2.5 py-2 text-right tabular-nums', c === null && 'text-[rgb(var(--text-tertiary))]', gap && 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]', selectedGrade === grades[i] && !gap && 'bg-[rgb(var(--state-warning-bg)/0.5)]')}>
                        {gap ? k('sheet.none') : cell(c)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          ))}
          <tfoot>
            <tr className="bg-[rgb(var(--state-warning-bg))] font-bold text-[rgb(var(--text-primary))]">
              <th scope="row" className="sticky left-0 bg-[rgb(var(--state-warning-bg))] px-2.5 py-2 text-left text-[rgb(var(--state-warning-fg))]">
                {k(`sheet.total.${per}`)}
                <span className="block text-xs font-normal">{per === 'year' ? k('sheet.totalSub') : k('sheet.totalSpread')}</span>
              </th>
              {model.totals.map((n, i) => <td key={grades[i]} className="whitespace-nowrap px-2.5 py-2 text-right tabular-nums">{money(Math.round(n))}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('sheet.note')}</p>
    </div>
  )
}
