/**
 * People › Leave (/people/leave?whose&month&view&dept&rec&who&day&req): who is away,
 * when, and what is still asked.
 *
 * Staff: what waits for an answer and who is away today, beside the month (a
 * phone reads the month by week, under the list). The principal and an
 * organization admin decide and record leave; a vice principal reads. A request
 * that waits opens beside the board; any other row opens the person's own leave. The school's
 * leave is read once around today, and once more for a month outside that
 * (`useBoardLeave`). The students' leave is `StudentLeave`, the viewer's own
 * is `MyLeave`; `useWhoseLeave` says who is offered which.
 */
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, useSchoolDate } from '@edforge/date-utils'
import { useDockPlace } from '@edforge/config/dock-place'
import { EmptyLine, ErrorState, InlineAlert, MobilePageFrame, NoAccess, OfflineLine, QueueListSkeleton, QueueMonthSkeleton, QueueSplit, cn, useIsPhone, useOnlineStatus, useQueueDevice } from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolDays } from '../hooks/usePeopleData'
import { useBoardLeave } from '../hooks/useBoardLeave'
import { useStaffRights } from '../hooks/useStaffRights'
import { useWhoseLeave } from '../hooks/useWhoseLeave'
import { MANY_WAITING, awayRows, calendarKindOf, departmentsOf, inDepartment, leaveEnd, leaveRows, leaveStart, leaveSummary, monthLabel, monthName, schoolMonthOf, waitingRows, type LeaveRow, type LeaveSearch } from '../lib/people'
import { LeaveFrame, type WhoseChoice } from '../components/leave/LeaveFrame'
import { DecideLeave } from '../components/leave/DecideLeave'
import { AwayToday, WaitingList } from '../components/leave/LeaveLists'
import { LeaveGrid, LeaveMonth } from '../components/leave/LeaveMonth'
import { useLeaveWords } from '../components/leave/leave-words'
import { MyLeave } from '../components/leave/MyLeave'
import { StudentLeave } from '../components/leave/StudentLeave'
import { RecordLeave } from '../components/leave/RecordLeave'

const QUIET_BUTTON = 'ef-btn bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] touch:text-base touch:leading-5.5'

function StaffLeave({ whose }: { whose: WhoseChoice }) {
  const { t, i18n } = useTranslation('people')
  const locale = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LeaveSearch
  const schoolId = useActiveSchoolId()
  const { canDecideLeave } = useStaffRights(schoolId)
  const phone = useIsPhone()
  const device = useQueueDevice()
  const online = useOnlineStatus()
  const { today, calendar } = useSchoolDate()
  const { n } = useLeaveWords()
  const kind = calendarKindOf(calendar)
  const now = useMemo(() => schoolMonthOf(today, kind), [today, kind])
  const month = useMemo(() => (search.month ? schoolMonthOf(search.month, kind) : now), [search.month, now, kind])
  const schoolDays = useSchoolDays(schoolId)
  const read = useBoardLeave(schoolId, month, today, true)
  const roster = usePeopleRoster(schoolId, { leave: true })
  const recording = !!search.rec && canDecideLeave
  const [answered, setAnswered] = useState<string>()

  const set = (patch: Partial<LeaveSearch>) => void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const record = () => set({ rec: true, who: undefined, day: undefined, req: undefined })
  const closeRecord = () => set({ rec: undefined, who: undefined, day: undefined })

  const { leaves, closures } = read
  const rows = useMemo(() => leaveRows({ leaves, today, schoolDays, closures }), [leaves, today, schoolDays, closures])
  const waiting = waitingRows(rows)
  const away = awayRows(rows)
  const request = recording ? undefined : waiting.find((r) => r.leave.leaveId === search.req)
  // Just answered: marked, and Record leave quiet, until the list comes back without it.
  const settling = !recording && !request ? waiting.find((r) => r.leave.leaveId === answered)?.leave.leaveId : undefined
  const daysKnown = (r: LeaveRow) => read.closuresKnown(leaveStart(r.leave), leaveEnd(r.leave))
  const sums = leaveSummary(rows, month)
  const many = waiting.length > MANY_WAITING
  const people = useMemo(() => new Map(roster.rows.map((r) => [r.id, r])), [roster.rows])
  const photoOf = (staffId: string) => people.get(staffId)?.staff.photoUrl
  const departments = departmentsOf(roster.rows)
  const dept = departments.some((d) => d.value === search.dept) ? search.dept : undefined
  const inDept = (r: LeaveRow) => {
    const person = people.get(r.leave.staffId)
    return !dept || (!!person && inDepartment(person, dept))
  }

  const failed = read.isError
  const loading = !failed && !read.isSuccess
  // Nothing asked and nobody away from this month on: one line says so.
  const nothing = !failed && !loading && month.from === now.from && !rows.some((r) => r.state === 'wait' || leaveEnd(r.leave) >= now.from)
  // The page asks for something else first (try again, or save the form), so recording steps down (P-2).
  const asks = failed || recording
  // Offline the form still opens; its save waits (RecordLeave).
  // On an iPad the dock carries Record leave, except under an error or just after an answer, where the header does.
  const offDock = device === 'ipad' && (failed || !!settling)
  useDockPlace({ shape: 'list', kind: 'Leave', asks, jobs: canDecideLeave && !offDock ? { 'Record leave': { label: t('leaveBoard.record.open'), onPress: record, icon: Plus } } : {} })

  const sub =
    failed || loading || nothing
      ? localDigits(monthLabel(now, locale), i18n.language)
      : [
          sums.waiting > 0 && t('leaveBoard.sub.waiting', { n: n(sums.waiting) }),
          t('leaveBoard.sub.away', { n: n(sums.awayToday) }),
          !many && t(month.from === now.from ? 'leaveBoard.sub.month' : 'leaveBoard.sub.monthNamed', { n: n(sums.month), month: monthName(month, locale) }),
        ]
          .filter(Boolean)
          .join(' · ')
  const monthProps = { month, today, rows: rows.filter(inDept), schoolDays, closures, closuresKnown: read.closuresKnown(month.from, month.to), counted: many, open: request?.leave.leaveId ?? settling }
  const board = <LeaveMonth {...monthProps} departments={departments} dept={dept} view={search.view} set={set} photoOf={photoOf} />

  const body = () => {
    if (failed) return <ErrorState title={t('leaveBoard.error')} onRetry={read.refetch} />
    if (loading) {
      return (
        <div aria-busy="true">
          <span role="status" className="sr-only">{t('leaveBoard.loading')}</span>
          <QueueSplit list={<QueueListSkeleton />} board={<QueueMonthSkeleton />} />
        </div>
      )
    }
    const notes = (
      <>
        {!online && !recording && !request && read.asOf && <OfflineLine offline savesHere={false} note={t('leaveBoard.offline')} className="mb-3" asOf={formatSchoolTime(new Date(read.asOf), { language: i18n.language })} />}
        {read.truncated && <InlineAlert variant="warning" className="mb-5">{t('leaveBoard.truncated')}</InlineAlert>}
      </>
    )
    if (nothing) {
      return (
        <>
          {notes}
          <EmptyLine>{t(canDecideLeave ? 'leaveBoard.nothing' : 'leaveBoard.nothingReads', { month: monthName(now, locale) })}</EmptyLine>
          {!phone && <div className="mt-5"><LeaveGrid {...monthProps} keyed={false} /></div>}
        </>
      )
    }
    const list = (
      <>
        <WaitingList rows={waiting} decides={canDecideLeave} daysKnown={daysKnown} photoOf={photoOf} answered={settling} />
        {phone ? board : <AwayToday rows={away} photoOf={photoOf} />}
      </>
    )
    return (
      <>
        {notes}
        <QueueSplit list={list} board={board} />
      </>
    )
  }

  const paneled = recording || !!request
  const action = canDecideLeave && !phone && (device === 'desktop' || offDock || paneled) && (
    <button type="button" className={cn('mt-3', asks || recording ? QUIET_BUTTON : request || settling ? 'ef-btn plain touch:text-base touch:leading-5.5' : 'ef-btn filled')} onClick={record}>
      <Plus aria-hidden="true" />
      {t('leaveBoard.record.open')}
    </button>
  )
  return (
    <LeaveFrame sub={sub} action={action} whose={whose}>
      {body()}
      {paneled && !online && <span data-page-offline="" hidden />}
      {recording && schoolId && <RecordLeave key={search.who ?? ''} schoolId={schoolId} people={roster.rows} loading={!roster.ready} defaultDay={search.day} defaultStaffId={search.who} onClose={closeRecord} />}
      {request && schoolId && (
        <DecideLeave
          key={request.leave.leaveId}
          schoolId={schoolId}
          row={request}
          rows={rows}
          people={people}
          schoolDays={schoolDays}
          closures={closures}
          daysKnown={daysKnown(request)}
          decides={canDecideLeave}
          onClose={() => {
            setAnswered(undefined)
            set({ req: undefined })
          }}
          onAnswered={() => {
            setAnswered(request.leave.leaveId)
            set({ req: undefined })
          }}
        />
      )}
    </LeaveFrame>
  )
}

export default function LeavePage() {
  const { t } = useTranslation('people')
  const phone = useIsPhone()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId()
  const options = useWhoseLeave(schoolId)
  const search = useSearch({ strict: false }) as LeaveSearch
  const picked = useRef(false)
  if (!schoolId) return null
  if (options.length === 0) {
    const refused = <NoAccess page={t('leaveBoard.title')} title={t('leaveBoard.noAccess')} who={t('leaveBoard.staffOnly')} />
    return phone ? <MobilePageFrame chrome="root" title={t('leaveBoard.title')}>{refused}</MobilePageFrame> : refused
  }
  const value = options.find((o) => o === search.whose) ?? options[0]!
  const whose: WhoseChoice = {
    options,
    value,
    picked,
    onChange: (next) => {
      picked.current = true
      void navigate({ to: '/leave', search: { whose: next === options[0] ? undefined : next, month: search.month }, replace: true })
    },
  }
  if (value === 'mine') return <MyLeave schoolId={schoolId} whose={whose} />
  if (value === 'students') return <StudentLeave schoolId={schoolId} whose={whose} />
  return <StaffLeave whose={whose} />
}
