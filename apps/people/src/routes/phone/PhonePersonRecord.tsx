/**
 * A person's Records rows on a phone (`?tab=work|leave|records|history`, #717
 * plan §4 B1): focused screens with "‹ {name}". Work lists assignments and
 * classrooms as rows (no sections table); Leave lists their requests and opens
 * the shared decision sheet; Records and History reuse the desktop sections.
 */
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsTenantAdmin } from '@edforge/abac'
import { useStaffRights } from '../../hooks/useStaffRights'
import { useTenantContext } from '@edforge/forms'
import type { StaffAssignmentResponseDto } from '@aibrains/shared-types'
import { Button, EmptyState, GroupedList, MobileCardList, MobileCardRow, MobilePageFrame, StatusBadge } from '@edforge/ui'
import { useStaffAssignments, useStaffLeaveRequests } from '../../hooks'
import { useSchoolDays } from '../../hooks/usePeopleData'
import { useSchools } from '../../hooks/useSchools'
import { useActiveSchoolId } from '../../stores/app.store'
import { navigateApp } from '@edforge/config/school-context-channel'
import { isHalfDay, isTaken, isWaiting, jobKey, leaveTypeKey, workingDaysOff, type LeaveState, type ProfileTab, type SectionLite } from '../../lib/people'
import { AssignToSchoolModal, CredentialsSection, EditAssignmentModal, EmploymentHistory, TrainingsSection } from '../../components/staff'
import { LeaveDecisionSheet, type LeaveDecision } from './LeaveDecisionSheet'
import { useLeaveDecisions } from '../../hooks/useLeaveDecisions'
import { usePerson } from './person'
import { usePush } from './push'

const STATE_TONE: Record<LeaveState, 'warning' | 'success' | 'neutral'> = { wait: 'warning', ok: 'success', away: 'neutral', taken: 'neutral', no: 'neutral', cancelled: 'neutral' }

export function PhonePersonRecord({ staffId, tab }: { staffId: string; tab: Exclude<ProfileTab, 'overview' | 'access'> }) {
  const { t } = useTranslation('people')
  const push = usePush()
  const { schoolId, staff, row, loading, error, refetch } = usePerson(staffId)
  const rights = useStaffRights(schoolId)
  const name = row?.name ?? ''
  const back = { label: name || t('staffList.title'), ...push({ to: '/staff/$staffId', params: { staffId }, search: {} }) }
  const title = t(`profile.phone.tab.${tab}`)
  if (loading || error || !staff || !row) {
    return <MobilePageFrame chrome="pushed" hideTabBar title={title} back={back} state={error || (!loading && !staff) ? 'error' : 'loading'} onRetry={refetch}>{null}</MobilePageFrame>
  }
  // Leave, records and history are confidential: the school's leads, an admin and the person themselves (16 Dec).
  if (tab !== 'work' && !rights.seesConfidential(staff)) {
    return <MobilePageFrame chrome="pushed" hideTabBar title={title} back={back}><EmptyState size="card" title={t('profile.private', { name: row.staff.firstName || name })} /></MobilePageFrame>
  }
  return (
    <MobilePageFrame chrome="pushed" hideTabBar title={title} back={back}>
      {tab === 'work' && <PersonWork staffId={staffId} name={name} rooms={row.teaching.classrooms} periods={row.teaching.periods} />}
      {tab === 'leave' && <PersonLeave staffId={staffId} />}
      {tab === 'records' && (
        <>
          <CredentialsSection staffId={staffId} canManage={rights.canEditStaff} />
          <TrainingsSection staffId={staffId} canManage={rights.canEditStaff} />
        </>
      )}
      {tab === 'history' && <EmploymentHistory staff={staff} />}
    </MobilePageFrame>
  )
}

function PersonWork({ staffId, name, rooms, periods }: { staffId: string; name: string; rooms: readonly SectionLite[]; periods: number | null }) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const isAdmin = useIsTenantAdmin()
  const { schoolMap } = useSchools()
  const assignments = useStaffAssignments(staffId)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<StaffAssignmentResponseDto | null>(null)
  const n = (v: number) => localDigits(v, i18n.language)
  const live = (assignments.data ?? []).filter((a) => !a.endDate)
  return (
    <>
      <MobileCardList
        header={t('profile.phone.assignments')}
        items={live}
        getKey={(a) => a.assignmentId}
        state={assignments.isPending ? 'loading' : assignments.isError ? 'error' : live.length === 0 ? 'empty' : 'ready'}
        onRetry={() => void assignments.refetch()}
        empty={{ title: t('profile.phone.noAssignments'), action: isAdmin ? { label: t('actions.assignToSchool'), onPress: () => setAdding(true) } : undefined }}
        renderRow={(a) => (
          <MobileCardRow
            title={schoolMap.get(a.schoolId) ?? a.schoolName ?? t('assignments.schoolFallback')}
            meta={[t(jobKey(a.role), { defaultValue: a.role }), a.beginDate ? t('profile.phone.fromDate', { date: format(a.beginDate, 'medium') }) : ''].filter(Boolean).join(' · ')}
            onPress={isAdmin ? () => setEditing(a) : undefined}
          />
        )}
      />
      {isAdmin && live.length > 0 && (
        <Button variant="secondary" size="lg" onClick={() => setAdding(true)}>
          <Plus className="h-5 w-5" aria-hidden="true" />
          {t('actions.assignToSchool')}
        </Button>
      )}
      {rooms.length > 0 && (
        <GroupedList header={t('profile.phone.classrooms', { count: rooms.length, n: n(rooms.length) })} footer={periods !== null ? t('profile.phone.periods', { count: periods, n: n(periods) }) : undefined}>
          {rooms.map((c) => (
            <MobileCardRow
              key={c.sectionId}
              title={[c.gradeLevel, c.sectionIdentifier ?? c.sectionNumber].filter(Boolean).join(' ') || c.courseName || c.sectionId}
              meta={c.courseName ?? c.courseCode}
              trailing={c.meetings?.length ? <span className="text-sm font-normal text-[rgb(var(--text-secondary))]">{t('profile.phone.perWeek', { count: c.meetings.length, n: n(c.meetings.length) })}</span> : undefined}
              href={`/academics/classrooms/${c.sectionId}`}
              onPress={() => navigateApp(`/academics/classrooms/${c.sectionId}`)}
            />
          ))}
        </GroupedList>
      )}
      <AssignToSchoolModal open={adding} onClose={() => setAdding(false)} staffId={staffId} staffName={name} />
      {editing && <EditAssignmentModal open onClose={() => setEditing(null)} staffId={staffId} assignment={editing} />}
    </>
  )
}

function PersonLeave({ staffId }: { staffId: string }) {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const { today, format, formatRange } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const schoolId = useActiveSchoolId()
  const { canDecideLeave } = useStaffRights(schoolId)
  const schoolDays = useSchoolDays(schoolId)
  const { row, roster } = usePerson(staffId)
  const leave = useStaffLeaveRequests(staffId)
  const decisions = useLeaveDecisions()
  const [open, setOpen] = useState<string | null>(null)
  const n = (v: number) => localDigits(v, i18n.language)
  const items: LeaveDecision[] = useMemo(
    () =>
      (leave.data ?? [])
        .slice()
        .sort((a, b) => b.startDate.localeCompare(a.startDate))
        .map((l) => ({
          leave: l,
          days: workingDaysOff(l, schoolDays),
          state: isWaiting(l.status) ? 'wait' : l.status === 'rejected' ? 'no' : l.status === 'cancelled' ? 'cancelled' : isTaken(l.status) ? (l.startDate.slice(0, 10) <= today && l.endDate.slice(0, 10) >= today ? 'away' : l.endDate.slice(0, 10) < today ? 'taken' : 'ok') : 'taken',
        })),
    [leave.data, schoolDays, today],
  )
  const selected = items.find((d) => d.leave.leaveId === open) ?? null
  const asRow = (d: LeaveDecision) => ({ leave: d.leave, state: d.state, days: d.days, overlaps: 0 })
  const range = (a: string, b: string) => (a.slice(0, 10) === b.slice(0, 10) ? format(a, 'monthDay') : formatRange(a, b, 'monthDay'))
  return (
    <>
      {canDecideLeave && row?.onStaff && (
        <Button size="lg" variant="secondary" onClick={() => void navigate({ to: '/leave', search: { rec: true, who: staffId } })}>
          {t('profile.record')}
        </Button>
      )}
      <MobileCardList
        items={items}
        getKey={(d) => d.leave.leaveId}
        state={leave.isPending ? 'loading' : leave.isError ? 'error' : items.length === 0 ? 'empty' : 'ready'}
        onRetry={() => void leave.refetch()}
        empty={{ title: t('profile.phone.noLeave') }}
        renderRow={(d) => (
          <MobileCardRow
            title={isHalfDay(d.leave.durationType) ? t('today.halfDay', { what: t(leaveTypeKey(d.leave.leaveType, archetype)) }) : t(leaveTypeKey(d.leave.leaveType, archetype))}
            meta={[range(d.leave.startDate, d.leave.endDate), t('leaveBoard.table.days', { count: d.days, n: n(d.days) })].join(' · ')}
            trailing={<StatusBadge tone={STATE_TONE[d.state]} size="sm">{t(`leaveBoard.state.${d.state}`)}</StatusBadge>}
            onPress={() => setOpen(d.leave.leaveId)}
          />
        )}
      />
      <LeaveDecisionSheet
        decision={selected}
        person={row}
        canDecide={canDecideLeave}
        busy={!!selected && decisions.busy === selected.leave.leaveId}
        today={today}
        schoolDays={schoolDays}
        yearStart={roster.yearStart}
        onClose={() => setOpen(null)}
        onApprove={() => selected && decisions.approve(asRow(selected), () => setOpen(null))}
        onTurnDown={(reason) => selected && decisions.turnDown(asRow(selected), reason, () => setOpen(null))}
        onCancel={(reason) => selected && decisions.cancel(asRow(selected), reason, () => setOpen(null))}
      />
    </>
  )
}
