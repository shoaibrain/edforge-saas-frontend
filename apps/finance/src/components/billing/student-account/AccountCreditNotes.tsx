/**
 * The student's credit notes on the account page: what is left on each and
 * its state today, the way into each one, and New credit note for the
 * people who may create one. The server has no student filter, so the
 * school's notes are read and this student's kept; when that read stops
 * short, the card says so.
 */
import { carryName } from '@edforge/config/carried-name'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { useIsConcessionApprover } from '@edforge/abac'
import { useStudentCreditNotes } from '@edforge/finance-services'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { schoolDateOptions } from '../../../utils/format-date'
import { STATE_PILL, stateOf } from '../credit-notes/credit-note-view'

const ORDER = { active: 0, upcoming: 1, applied: 2, expired: 3, cancelled: 4 } as const

export function AccountCreditNotes({ schoolId, studentId, name, settings, format }: {
  schoolId: string
  studentId: string
  name: string
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.${key}`, o)
  const today = useSchoolToday()
  const approver = useIsConcessionApprover(schoolId)
  const query = useStudentCreditNotes(schoolId, studentId)
  const dates = schoolDateOptions(settings, i18n.language)
  const notes = [...(query.data?.items ?? [])].sort((a, b) => ORDER[stateOf(a, today)] - ORDER[stateOf(b, today)])
  const live = notes.filter((n) => stateOf(n, today) === 'active')
  const left = live.reduce((sum, n) => sum + n.remainingAmount, 0)

  return (
    <section aria-label={k('student.title')} className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <h2 className="flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">{k('student.title')}</h2>
        {live.length > 0 && <span className="text-xs font-semibold text-[rgb(var(--tint-ink))]">{k('student.left', { amount: format(left) })}</span>}
      </div>
      {query.isLoading ? (
        <p role="status" className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{k('student.loading')}</p>
      ) : query.isError ? (
        <p role="alert" className="px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {k('student.failed')}{' '}
          <button type="button" className="font-semibold underline" onClick={() => void query.refetch()}>{k('empty.retry')}</button>
        </p>
      ) : notes.length === 0 ? (
        <p className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{k('student.none')}</p>
      ) : (
        <ul>
          {notes.map((n) => {
            const state = stateOf(n, today)
            return (
              <li key={n.id} className="border-t border-[rgb(var(--border-primary))] first:border-t-0">
                <Link to="/credit-notes" search={{ sel: n.id }} className="flex items-start gap-3 px-4 py-2.5 text-sm hover:bg-[rgb(var(--background-tertiary))]">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[rgb(var(--text-primary))]">{k(`types.${n.type}`)}</span>
                    <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">
                      {n.expiryDate ? k('table.until', { date: formatSchoolDate(n.expiryDate, 'medium', dates) }) : n.description}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{k('table.leftOf', { left: format(n.remainingAmount) })}</span>
                    <span className={cn('inline-flex h-5 items-center rounded-full px-2 text-xs font-bold', STATE_PILL[state])}>{k(`state.${state}`)}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {query.data && !query.data.complete && (
        <p className="border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-xs text-[rgb(var(--text-tertiary))]">{k('student.partial')}</p>
      )}
      {approver && (
        <Link
          to="/credit-notes/new"
          search={{ studentId }}
          state={carryName(name)}
          className="flex items-center gap-2 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--background-tertiary))]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {k('new')}
        </Link>
      )}
    </section>
  )
}
