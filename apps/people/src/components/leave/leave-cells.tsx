/**
 * The leave sheet's cells (P6): the dates in the school's calendar with the
 * school days they take (the Gregorian dates beneath on a Bikram Sambat
 * school), the type in the school's words, how many others are away those
 * days, when it was asked and its state as a status word.
 */
import { StatusWord, type StatusWordTone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import type { LeaveRow, LeaveState } from '../../lib/people'
import { daysAgo } from '../staff-list/quick-action'
import { useLeaveRange, useLeaveTypeWord } from './leave-words'

const STATE_TONE: Record<LeaveState, StatusWordTone> = { wait: 'warning', away: 'neutral', ok: 'success', taken: 'neutral', no: 'neutral', cancelled: 'neutral' }

export function LeaveDates({ row, withDays = false }: { row: LeaveRow; withDays?: boolean }) {
  const { t, i18n } = useTranslation('people')
  const { calendar } = useSchoolDate()
  const range = useLeaveRange()
  const l = row.leave
  const days = t('leaveBoard.table.days', { count: row.days, n: localDigits(row.days, i18n.language) })
  const under = [calendar === 'bikram_sambat' ? range(l.startDate, l.endDate, { calendar: 'gregorian' }) : '', withDays ? days : ''].filter(Boolean).join(' · ')
  return (
    <>
      <span className="block text-[rgb(var(--text-primary))]">{range(l.startDate, l.endDate)}</span>
      {under && <span className="block text-sm text-[rgb(var(--text-secondary))]">{under}</span>}
    </>
  )
}

export function PhoneLeaveSub({ row, today }: { row: LeaveRow; today: string }) {
  const { t, i18n } = useTranslation('people')
  const range = useLeaveRange()
  const word = useLeaveTypeWord()(row)
  const l = row.leave
  const days = t('leaveBoard.table.days', { count: row.days, n: localDigits(row.days, i18n.language) })
  const asked = row.state === 'wait' ? daysAgo(t, l.createdAt, today, i18n.language) : undefined
  return (
    <>
      <span className="block">{[word, range(l.startDate, l.endDate), days].join(' · ')}</span>
      {asked && <span className="block text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.board.asked', { when: asked })}</span>}
    </>
  )
}

export function LeaveTypeWord({ row }: { row: LeaveRow }) {
  return <>{useLeaveTypeWord()(row)}</>
}

export function AlsoAway({ row }: { row: LeaveRow }) {
  const { t, i18n } = useTranslation('people')
  if (row.overlaps === 0) return <span className="text-[rgb(var(--text-secondary))]">{t('leaveBoard.sheet.nobody')}</span>
  return <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{t('leaveBoard.sheet.people', { count: row.overlaps, n: localDigits(row.overlaps, i18n.language) })}</span>
}

export function LeaveStatus({ row }: { row: LeaveRow }) {
  const { t } = useTranslation('people')
  return <StatusWord tone={STATE_TONE[row.state]} label={t(`leaveBoard.state.${row.state}`)} />
}

/** A waiting request: how long ago it was asked. A decided one: what was decided. */
export function Asked({ row, today }: { row: LeaveRow; today: string }) {
  const { t, i18n } = useTranslation('people')
  if (row.state !== 'wait') return <LeaveStatus row={row} />
  return <span className="text-[rgb(var(--text-secondary))]">{daysAgo(t, row.leave.createdAt, today, i18n.language) ?? '—'}</span>
}
