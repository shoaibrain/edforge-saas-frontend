/**
 * The leave decision sheet (#717 plan §4 B1, P5): who, the dates, type and
 * days, the reason in their words, classes needing cover, this year, then
 * Turn down (asks for a reason) and Approve leave. Approved leave offers
 * Cancel leave instead. Read-only for anyone who cannot decide. One sheet for
 * the leave board and a person's Leave screen.
 */
import { useMemo } from 'react'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { StaffAvatar } from '../../components/people-ui/StaffAvatar'
import { useTenantContext } from '@edforge/forms'
import { Button, GroupedList, ListRow, Sheet } from '@edforge/ui'
import { useStaffLeaveRequests } from '../../hooks'
import { calendarKindOf, dayNumber, isHalfDay, isTaken, jobKey, leaveTypeKey, monthLabel, schoolMonthOf, workingDaysOff, type LeaveState, type PersonRow } from '../../lib/people'
import { useConfirm } from '../../components/people-ui/confirm'

export interface LeaveDecision {
  leave: LeaveRequestResponseDto
  state: LeaveState
  days: number
}

export function LeaveDecisionSheet({ decision, person, canDecide, busy, today, schoolDays, yearStart, onClose, onApprove, onTurnDown, onCancel }: {
  decision: LeaveDecision | null
  person?: PersonRow
  canDecide: boolean
  busy: boolean
  today: string
  schoolDays: readonly number[]
  yearStart?: string
  onClose: () => void
  onApprove: () => void
  onTurnDown: (reason: string) => void
  onCancel: (reason: string) => void
}) {
  const { t, i18n } = useTranslation('people')
  const { format, calendar } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const { askReason, sheet: reasonSheet } = useConfirm()
  const l = decision?.leave
  const mine = useStaffLeaveRequests(l?.staffId).data
  const n = (v: number) => localDigits(v, i18n.language)
  const ne = i18n.language?.startsWith('ne')
  const kind = calendarKindOf(calendar)
  const type = (k: string) => t(leaveTypeKey(k, archetype))

  const year = useMemo(() => {
    const from = yearStart ?? `${today.slice(0, 4)}-01-01`
    const by = new Map<string, number>()
    for (const x of mine ?? []) {
      if (!isTaken(x.status) || x.endDate < from || x.startDate > today) continue
      by.set(x.leaveType, (by.get(x.leaveType) ?? 0) + workingDaysOff(x, schoolDays, from, today))
    }
    return [...by].filter(([, d]) => d > 0)
  }, [mine, yearStart, today, schoolDays])

  if (!decision || !l) return null

  const first = person?.staff.firstName ?? l.staffName.split(' ')[0]
  const job = person ? [t(jobKey(person.staff.role), { defaultValue: person.staff.role }), person.staff.title].filter(Boolean).join(' · ') : undefined
  const rooms = person?.teaching.classrooms.length ?? 0
  const half = isHalfDay(l.durationType)
  const taken = year.reduce((s, [, d]) => s + d, 0)
  const tile = (label: string, day: string) => (
    <div className="flex flex-1 flex-col items-center rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2.5 text-center">
      <span className="text-sm text-[rgb(var(--text-secondary))]">{label}</span>
      <b className="text-3xl font-bold leading-tight text-[rgb(var(--text-primary))]">{n(dayNumber(day, kind))}</b>
      <span className="text-sm text-[rgb(var(--text-secondary))]">
        {format(day, 'weekday').split(',')[0]}, {monthLabel(schoolMonthOf(day, kind), ne ? 'ne' : 'en').split(' ')[0]}
      </span>
    </div>
  )

  const turnDown = async () => {
    const reason = await askReason({ title: t('common.phone.turnDownTitle', { name: first }), body: t('common.phone.turnDownBody', { name: first }), reasonLabel: t('leaveBoard.look.reason'), confirmLabel: t('leaveBoard.do.turnDown'), tone: 'danger' })
    if (reason) onTurnDown(reason)
  }
  const cancel = async () => {
    const reason = await askReason({ title: t('leaveBoard.do.cancelConfirm'), body: t('common.phone.cancelBody', { name: first }), reasonLabel: t('leaveBoard.look.cancelReason'), confirmLabel: t('leaveBoard.do.cancel'), cancelLabel: t('leaveBoard.do.back'), tone: 'danger' })
    if (reason) onCancel(reason)
  }
  const waiting = decision.state === 'wait'
  const cancellable = decision.state === 'away' || decision.state === 'ok'

  const footer = canDecide && waiting ? (
    <div className="flex w-full flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={() => void turnDown()} disabled={busy}>{t('leaveBoard.do.turnDown')}</Button>
        <Button size="lg" onClick={onApprove} isLoading={busy}>{t('leaveBoard.phone.approve')}</Button>
      </div>
      <p className="m-0 text-center text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.phone.turnDownNote', { name: first })}</p>
    </div>
  ) : canDecide && cancellable ? (
    <Button variant="secondary" size="lg" className="w-full" onClick={() => void cancel()} disabled={busy}>{t('leaveBoard.do.cancel')}</Button>
  ) : undefined

  return (
    <Sheet
      open
      onClose={onClose}
      closeOnBack
      closeDisabled={busy}
      title={l.staffName}
      description={job}
      icon={<StaffAvatar decorative name={l.staffName || '?'} size="lg" className="ring-0" staffId={l.staffId} photoUrl={person?.staff.photoUrl} />}
      footer={footer}
    >
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          {l.startDate === l.endDate ? tile(t('leaveBoard.phone.on'), l.startDate.slice(0, 10)) : <>{tile(t('leaveBoard.phone.from'), l.startDate.slice(0, 10))}{tile(t('leaveBoard.phone.to'), l.endDate.slice(0, 10))}</>}
        </div>
        <GroupedList aria-label={t('leaveBoard.look.label')} className="[&>ul]:bg-[rgb(var(--background-primary))]">
          <ListRow
            title={
              half
                ? t('leaveBoard.phone.halfLine', { type: type(l.leaveType), part: t(l.durationType === 'half_day_am' ? 'leaveBoard.phone.morning' : 'leaveBoard.phone.afternoon').toLowerCase() })
                : t('leaveBoard.phone.fullLine', { type: type(l.leaveType), count: decision.days, n: n(decision.days) })
            }
          />
          {l.reason && (
            <ListRow
              title={
                <span className="flex flex-col">
                  <span className="text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.phone.reason')}</span>
                  <span>{l.reason}</span>
                </span>
              }
            />
          )}
          {rooms > 0 && <ListRow title={<span className="text-[rgb(var(--state-warning-fg))]">{t('leaveBoard.phone.cover', { count: rooms, n: n(rooms) })}</span>} />}
          {mine && (
            <ListRow
              title={t('leaveBoard.phone.yearTaken', { count: taken, n: n(taken) })}
              subtitle={[...year.map(([k, d]) => `${type(k)} ${n(d)}`), t('leaveBoard.phone.noPolicy')].join(' · ')}
            />
          )}
        </GroupedList>
      </div>
      {reasonSheet}
    </Sheet>
  )
}
