/**
 * The Student accounts rows: the child (student id when two share a name),
 * what they owe and whether an agreement covers them, how late as a bar
 * (previous dues, the school's carried-forward balance, in violet), previous
 * dues, paid this year and the last payment; a page at a time. Previous dues
 * always show, also beside the quick look.
 */
import type { KeyboardEvent } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Pager, StackBar, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { UuidBadge } from '@edforge/archetype'
import { dayLabel, pageOf, PAGE_SIZES, type CalendarKind } from '../../../lib/finance'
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
  page?: number
  size: number
  onPage: (page: number) => void
  onSize: (size: number) => void
  emptyText: string
  onClear?: () => void
  /** The quick look is open beside the list: below 2xl, Paid this year and Last payment give way to it. */
  compact?: boolean
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`accountsList.${key}`, o)
  const slice = pageOf(p.rows, p.page, p.size)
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
        {p.onClear && <button type="button" className="mt-3 font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={p.onClear}>{k('empty.clear')}</button>}
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-max text-sm xl:min-w-0">
          <thead className="border-b border-[rgb(var(--border-secondary))]">
            <tr>
              <th className={TH}>{k('table.child')}</th>
              <th className={cn(TH, 'text-right')}>{k('table.owed')}</th>
              <th className={TH}>{k('table.late')}</th>
              <th className={cn(TH, 'text-right')}>{k('table.previous')}</th>
              <th className={cn(TH, 'text-right', side)}>{k('table.paid')}</th>
              <th className={cn(TH, side)}>{k('table.last')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
            {slice.rows.map((r) => {
              const a = r.age
              return (
                <tr
                  key={r.account.id}
                  data-row-id={r.account.studentId}
                  tabIndex={0}
                  aria-selected={p.selectedId === r.account.studentId}
                  onClick={() => p.onOpen(r)}
                  onKeyDown={(e) => onKey(e, r)}
                  className={cn('cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]', p.selectedId === r.account.studentId && 'bg-[rgb(var(--crayon-teal-soft)/0.5)]')}
                >
                  <td className={TD}>
                    <span className="flex items-center gap-3">
                      <Avatar name={r.name || '?'} src={avatarUrl('student', r.account.studentId)} size="md" />
                      <span className="min-w-0">
                        <b className="block truncate text-[rgb(var(--text-primary))]">{r.name || k('table.unnamed')}</b>
                        <span className="flex flex-wrap items-center gap-1 text-xs text-[rgb(var(--text-tertiary))]">
                          {r.grade && <span>{p.gradeLabel(r.grade)}</span>}
                          {r.sameName > 0 && (
                            <>
                              <span>· {k('table.sameName', { count: r.sameName })}</span>
                              <UuidBadge value={r.account.studentId} />
                            </>
                          )}
                        </span>
                        {r.repeats.count > 0 && <span className="mt-0.5 inline-block rounded bg-[rgb(var(--crayon-violet-soft))] px-1.5 text-xs font-semibold text-[rgb(var(--crayon-violet-ink))]">{k('table.repeats', { count: r.repeats.count })}</span>}
                      </span>
                    </span>
                  </td>
                  <td className={cn(TD, 'text-right')}>
                    <b className={cn('whitespace-nowrap tabular-nums', r.owed > 0 ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]')}>{p.money(r.owed)}</b>
                    {r.onAgreement && <span className="block text-xs text-[rgb(var(--crayon-gold-ink))]">{k('table.onAgreement')}</span>}
                  </td>
                  <td className={cn(TD, 'w-44')}>
                    {a.total > 0 ? (
                      <>
                        <StackBar
                          label={k('table.ageBarPrevious', { notDue: p.money(a.notDue), late: p.money(a.late), previous: p.money(a.previousDues) })}
                          parts={[{ value: a.notDue, tone: 'rest' }, { value: a.d1_30 + a.d31_60, tone: 'part' }, { value: a.d60plus, tone: 'red' }, { value: a.previousDues, tone: 'violet' }]}
                        />
                        <span className="mt-1 block text-xs text-[rgb(var(--text-secondary))]">
                          {a.oldestDaysLate > 0 ? k('table.daysLate', { count: a.oldestDaysLate }) : a.total - a.previousDues > 0 ? k('table.notDue') : k('table.previousOnly')}
                          {r.other > 0 && <span className="block">{k('table.other', { amount: p.money(r.other) })}</span>}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs text-[rgb(var(--text-tertiary))]">—</span>
                    )}
                  </td>
                  <td className={cn(TD, 'whitespace-nowrap text-right tabular-nums', r.previous > 0 && 'font-semibold text-[rgb(var(--crayon-violet-ink))]')}>{r.previous > 0 ? p.money(r.previous) : '—'}</td>
                  <td className={cn(TD, 'text-right tabular-nums', side)}>{p.money(r.paidYear)}</td>
                  <td className={cn(TD, side)}>{r.account.lastPaymentDate ? dayLabel(r.account.lastPaymentDate, p.calendar, p.lang) : <span className="text-[rgb(var(--text-tertiary))]">{k('table.never')}</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <Pager className="border-t border-[rgb(var(--border-secondary))] px-4 py-3" page={slice.page} pages={slice.pages} from={slice.from} to={slice.to} total={slice.total} size={p.size} sizes={PAGE_SIZES} onPage={p.onPage}
        onSize={p.onSize}
        labels={{
          range: (from, to, total) => k('footer.range', { from, to, total }),
          rowsPerPage: k('footer.rowsPerPage'),
          previous: k('footer.previous'),
          next: k('footer.next'),
          page: (n) => k('footer.page', { page: n }),
          nav: k('footer.nav'),
        }}
      />
    </div>
  )
}
