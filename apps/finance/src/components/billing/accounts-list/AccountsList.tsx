/**
 * The Student accounts rows, as the server pages them (S4-07): the child,
 * what they owe (with the previous dues inside it, the school's
 * carried-forward balance), what of it is past due when the server says
 * (`overdueAmount`), and the last payment. The footer says how many are
 * loaded and loads the next page.
 */
import type { KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Table, cn } from '@edforge/ui'
import { dayLabel, type CalendarKind } from '../../../lib/finance'
import type { AccountRow } from './accounts-view'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'

export function AccountsList(p: {
  rows: readonly AccountRow[]
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  gradeLabel: (g: string) => string
  selectedId?: string
  onOpen: (row: AccountRow) => void
  emptyText: string
  onClear?: () => void
  /** The quick look is open beside the list: below 2xl, Last payment gives way to it. */
  compact?: boolean
  /** How many are loaded, and the button that loads more. */
  footer?: ReactNode
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const side = p.compact ? 'hidden 2xl:table-cell' : ''
  const onKey = (e: KeyboardEvent<HTMLElement>, r: AccountRow) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(r)
    }
  }
  if (p.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
        <p>{p.emptyText}</p>
        {p.onClear && <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={p.onClear}>{k('empty.clear')}</button>}
        {p.footer && <div className="mt-3">{p.footer}</div>}
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <Table className="w-full min-w-max text-sm xl:min-w-0">
        <thead className="border-b border-[rgb(var(--border-secondary))]">
          <tr>
            <th className={TH}>{k('table.child')}</th>
            <th className={cn(TH, 'text-right')}>{k('table.owed')}</th>
            <th className={TH}>{k('table.late')}</th>
            <th className={cn(TH, side)}>{k('table.last')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
          {p.rows.map((r) => (
            <tr
              key={r.account.id}
              data-row-id={r.account.studentId}
              tabIndex={0}
              aria-selected={p.selectedId === r.account.studentId}
              onClick={() => p.onOpen(r)}
              onKeyDown={(e) => onKey(e, r)}
              className={cn('cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]', p.selectedId === r.account.studentId && 'bg-[rgb(var(--tint-soft)/0.5)]')}
            >
              <td className={TD}>
                <span className="flex items-center gap-3">
                  <Avatar name={r.name || '?'} size="md" />
                  <span className="min-w-0">
                    <b className="block truncate text-[rgb(var(--text-primary))]">{r.name || k('table.unnamed')}</b>
                    {r.grade && <span className="text-xs text-[rgb(var(--text-tertiary))]">{p.gradeLabel(r.grade)}</span>}
                  </span>
                </span>
              </td>
              <td className={cn(TD, 'text-right')}>
                <b className={cn('whitespace-nowrap tabular-nums', r.owed > 0 ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]')}>{p.money(r.owed)}</b>
                {r.previous > 0 && <span className="block whitespace-nowrap text-xs text-[rgb(var(--text-secondary))]">{k('table.inclPrevious', { amount: p.money(r.previous) })}</span>}
              </td>
              <td className={cn(TD, 'w-44 text-xs')}>
                {r.late !== null && r.late > 0 ? (
                  <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('phone.overdueAmount', { amount: p.money(r.late) })}</span>
                ) : r.late === 0 && r.owed - r.previous > 0 ? (
                  <span className="text-[rgb(var(--text-secondary))]">{k('table.notDue')}</span>
                ) : (
                  <span className="text-[rgb(var(--text-tertiary))]">—</span>
                )}
              </td>
              <td className={cn(TD, side)}>{r.account.lastPaymentDate ? dayLabel(r.account.lastPaymentDate, p.calendar, p.lang) : <span className="text-[rgb(var(--text-tertiary))]">{k('table.never')}</span>}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      {p.footer && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgb(var(--border-secondary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{p.footer}</div>}
    </div>
  )
}
