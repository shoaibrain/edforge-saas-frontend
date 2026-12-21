/**
 * The Leave list's cells (the Leave ListSpec's values, #790 S8-08): who and
 * why, the dates and working days, the type, classrooms, and the answer: an
 * inline Approve (or Review, when someone is already away on those days) and
 * Turn down for a waiting request, else its state.
 */
import { StatusWord } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { isHalfDay, leaveTypeKey, type LeaveRow } from '../../lib/people'
import { Chip } from '../people-ui/parts'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { daysAgo } from '../staff-list/quick-action'
import { tonal } from '../people-ui/tones'

const OUTLINE = 'inline-flex h-8 touch:h-11 items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-50'

export function LeavePerson({ row, photoUrl }: { row: LeaveRow; photoUrl?: string }) {
  const l = row.leave
  return (
    <span className="flex items-center gap-3">
      <StaffAvatar decorative name={l.staffName || '?'} staffId={l.staffId} photoUrl={photoUrl} size="sm" />
      <span className="min-w-0">
        <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{l.staffName}</b>
        {l.reason && <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">“{l.reason}”</span>}
      </span>
    </span>
  )
}

export function LeaveWhen({ row }: { row: LeaveRow }) {
  const { t, i18n } = useTranslation('people')
  const { formatRange, format, calendar } = useSchoolDate()
  const l = row.leave
  const range = (a: string, b: string, o?: { calendar: 'gregorian' }) => (a === b ? format(a, 'monthDay', o) : formatRange(a, b, 'monthDay', o))
  const days = t('leaveBoard.table.days', { count: row.days, n: localDigits(row.days, i18n.language) })
  return (
    <>
      <span className="block text-[rgb(var(--text-primary))]">{range(l.startDate, l.endDate)}</span>
      <span className="block text-xs text-[rgb(var(--text-tertiary))]">{calendar === 'bikram_sambat' ? `${range(l.startDate, l.endDate, { calendar: 'gregorian' })} · ${days}` : days}</span>
    </>
  )
}

export function LeaveType({ row }: { row: LeaveRow }) {
  const { t } = useTranslation('people')
  const archetype = useTenantContext().archetype ?? null
  const l = row.leave
  return <Chip tone="neutral">{isHalfDay(l.durationType) ? t('today.halfDay', { what: t(leaveTypeKey(l.leaveType, archetype)) }) : t(leaveTypeKey(l.leaveType, archetype))}</Chip>
}

export function LeaveClasses({ rooms }: { rooms: number | null }) {
  const { t, i18n } = useTranslation('people')
  return (
    <span className="text-xs text-[rgb(var(--text-secondary))]">
      {rooms === null ? t('leaveBoard.table.notTeacher') : rooms === 0 ? t('staffList.row.noClassroom') : t('leaveBoard.table.rooms', { count: rooms, n: localDigits(rooms, i18n.language) })}
    </span>
  )
}

export interface LeaveAnswerProps {
  row: LeaveRow
  today: string
  canDecide: boolean
  busyId?: string
  onApprove: (row: LeaveRow) => void
  onReview: (row: LeaveRow) => void
  onTurnDown: (row: LeaveRow) => void
}

export function LeaveAnswer({ row: r, today, canDecide, busyId, onApprove, onReview, onTurnDown }: LeaveAnswerProps) {
  const { t, i18n } = useTranslation('people')
  const l = r.leave
  return (
    <span className="inline-flex flex-col items-end gap-1">
      {r.state === 'wait' && canDecide ? (
        <span className="inline-flex gap-2">
          {r.overlaps > 0 ? (
            <button type="button" className={tonal('danger')} onClick={() => onReview(r)}>{t('leaveBoard.do.review')}</button>
          ) : (
            <>
              <button type="button" className={tonal('action')} disabled={busyId === l.leaveId} onClick={() => onApprove(r)} aria-label={t('leaveBoard.do.approveFor', { name: l.staffName })}>
                {t('leaveBoard.do.approve')}
              </button>
              <button type="button" className={OUTLINE} disabled={busyId === l.leaveId} onClick={() => onTurnDown(r)} aria-label={t('leaveBoard.do.turnDownFor', { name: l.staffName })}>
                {t('leaveBoard.do.turnDown')}
              </button>
            </>
          )}
        </span>
      ) : r.state === 'wait' ? (
        <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{t('leaveBoard.state.wait')}</span>
      ) : r.state === 'away' ? (
        <StatusWord tone="neutral" label={t('leaveBoard.state.away')} />
      ) : r.state === 'ok' ? (
        <StatusWord tone="success" label={t('leaveBoard.state.ok')} />
      ) : r.state === 'no' ? (
        <StatusWord tone="neutral" label={t('leaveBoard.state.no')} />
      ) : (
        <span className="text-[rgb(var(--text-secondary))]">{t(`leaveBoard.state.${r.state}`)}</span>
      )}
      {r.state === 'wait' && l.createdAt && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('leaveBoard.table.asked', { when: daysAgo(t, l.createdAt, today, i18n.language) })}</span>}
    </span>
  )
}
