/**
 * The year's fees grouped by type: name and its rules, the price per bill and
 * per year, the grades on the school's own ladder, since when (and which
 * version), and what it billed this year with the share paid.
 */
import type { KeyboardEvent } from 'react'
import { useTranslation } from '@edforge/i18n'
import { StackBar, cn } from '@edforge/ui'
import { appliesToGrade, dayLabel, perBill, yearlyOf, type CalendarKind, type CatalogEntry } from '../../../lib/finance'
import { GROUP_TONE, gradeSpan, type FeesGroup } from './fees-view'
import { OptInBadge } from './OptInBadge'

const TH = 'px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const TD = 'px-3 py-3 align-middle'
const TAG = 'inline-flex h-5 items-center rounded-full px-2 text-xs font-semibold'

export function FeesList(p: {
  groups: readonly FeesGroup[]
  grades: readonly string[]
  calendar: CalendarKind
  lang: 'en' | 'ne'
  money: (n: number) => string
  short: (n: number) => string
  gradeLabel: (g: string) => string
  selectedId?: string
  onOpen: (e: CatalogEntry) => void
  emptyText: string
  onClear?: () => void
  compact?: boolean
}) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.${key}`, o)
  const side = p.compact ? 'hidden 2xl:table-cell' : ''
  const onKey = (e: KeyboardEvent<HTMLElement>, row: CatalogEntry) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      p.onOpen(row)
    }
  }
  if (p.groups.length === 0) {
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
              <th className={TH}>{k('table.fee')}</th>
              <th className={cn(TH, 'text-right')}>{k('table.price')}</th>
              <th className={cn(TH, side)}>{k('table.grades')}</th>
              <th className={cn(TH, side)}>{k('table.since')}</th>
              <th className={TH}>{k('table.billed')}</th>
            </tr>
          </thead>
          {p.groups.map((g) => (
            <tbody key={g.group} className="divide-y divide-[rgb(var(--border-secondary))] border-t border-[rgb(var(--border-secondary))]">
              <tr className="bg-[rgb(var(--background-primary))]">
                <td colSpan={5} className="px-3 py-2 text-xs text-[rgb(var(--text-secondary))]">
                  <span className="inline-flex items-center gap-2">
                    <i className={cn('inline-block h-2 w-2 rounded-sm', GROUP_TONE[g.group])} aria-hidden="true" />
                    <b className="font-semibold text-[rgb(var(--text-primary))]">{k(`groups.${g.group}`)}</b>
                    {k('table.groupSum', { count: g.rows.length, billed: p.short(g.billed) })}
                  </span>
                </td>
              </tr>
              {g.rows.map((row) => {
                const fee = row.fee
                const recurring = fee.frequency === 'monthly' || fee.frequency === 'quarterly'
                const taxed = fee.taxType && fee.taxType !== 'none' && Number(fee.taxRate) > 0
                const u = row.usage
                const on = p.selectedId === fee.id
                return (
                  <tr
                    key={row.key}
                    data-row-id={fee.id}
                    tabIndex={0}
                    aria-selected={on}
                    onClick={() => p.onOpen(row)}
                    onKeyDown={(e) => onKey(e, row)}
                    className={cn('cursor-pointer hover:bg-[rgb(var(--background-tertiary)/0.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]', on && 'bg-[rgb(var(--crayon-teal-soft)/0.5)]')}
                  >
                    <td className={TD}>
                      <b className="block text-[rgb(var(--text-primary))]">{fee.name}</b>
                      {fee.description && <span className="block max-w-sm truncate text-xs text-[rgb(var(--text-tertiary))]">{fee.description}</span>}
                      <span className="mt-1 flex flex-wrap gap-1">
                        {fee.autoApplyOnEnrollment && fee.isActive && <span className={cn(TAG, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]')}>{k('tags.onEnrolment')}</span>}
                        {!!fee.enrollmentTypes?.length && <span className={cn(TAG, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>{k('tags.newOnly')}</span>}
                        {fee.assignmentMode === 'opt_in' && <OptInBadge feeId={fee.id} />}
                        {taxed && <span className={cn(TAG, 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]')}>{k('tags.tax', { type: fee.taxType, rate: fee.taxRate })}</span>}
                        {row.copies > 1 && <span className={cn(TAG, 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]')}>{k('tags.copies', { count: row.copies })}</span>}
                        {row.standing === 'test' && <span className={cn(TAG, 'border border-dashed border-[rgb(var(--border-primary))] italic text-[rgb(var(--text-tertiary))]')}>{k('tags.test')}</span>}
                        {row.standing === 'retired' && <span className={cn(TAG, 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>{k('tags.retired')}</span>}
                      </span>
                    </td>
                    <td className={cn(TD, 'text-right')}>
                      <b className="block whitespace-nowrap tabular-nums text-[rgb(var(--text-primary))]">{p.money(perBill(fee))}</b>
                      <span className="block whitespace-nowrap text-xs text-[rgb(var(--text-secondary))]">
                        {k(`per.${fee.frequency}`)}
                        {recurring && ` · ${k('per.yearly', { amount: p.money(yearlyOf(fee)) })}`}
                      </span>
                    </td>
                    <td className={cn(TD, 'w-48', side)}>
                      <span className="flex gap-0.5" aria-hidden="true">
                        {p.grades.map((gr) => <i key={gr} className={cn('block h-2.5 flex-1 rounded-sm', appliesToGrade(fee, gr) ? 'bg-[rgb(var(--crayon-gold))]' : 'bg-[rgb(var(--background-tertiary))]')} />)}
                      </span>
                      <span className="mt-1 block text-xs text-[rgb(var(--text-secondary))]">
                        {gradeSpan(fee, p.grades, p.gradeLabel, k('table.allGrades'))}
                        {fee.assignmentMode === 'opt_in' && ` · ${k('table.chosenStudents')}`}
                      </span>
                    </td>
                    <td className={cn(TD, side)}>
                      <span className="block whitespace-nowrap">{fee.effectiveFrom ? dayLabel(fee.effectiveFrom, p.calendar, p.lang) : '—'}</span>
                      {row.versions.length > 1 && (
                        <span className="mt-0.5 inline-flex h-5 items-center rounded-full bg-[rgb(var(--crayon-violet-soft))] px-2 text-xs font-semibold text-[rgb(var(--crayon-violet-ink))]">
                          {k('table.version', { version: fee.version ?? row.versions.length, was: p.money(perBill(row.versions[1])) })}
                        </span>
                      )}
                    </td>
                    <td className={cn(TD, 'w-52')}>
                      {!u ? (
                        <span className="text-xs text-[rgb(var(--text-tertiary))]">—</span>
                      ) : u.billed > 0 ? (
                        <>
                          <StackBar label={k('table.billedBar', { billed: p.money(u.billed), paid: p.money(u.paid) })} parts={[{ value: u.paid, tone: 'done' }, { value: Math.max(0, u.billed - u.paid), tone: 'part' }]} />
                          <span className="mt-1 block text-xs text-[rgb(var(--text-secondary))]">{k('table.billedLine', { billed: p.short(u.billed), count: u.students, pct: Math.round((u.paid / u.billed) * 100) })}</span>
                        </>
                      ) : (
                        <span className="text-xs text-[rgb(var(--text-tertiary))]">{u.drafts > 0 ? k('table.draftsOnly', { count: u.drafts }) : k('table.neverBilled')}</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  )
}
