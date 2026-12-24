/**
 * People › Leave (/people/leave?whose&month&view&dept&rec&who&day): who is away,
 * when, and what is still asked.
 *
 * What waits for an answer and who is away today, beside the month (a phone
 * reads the month by week, under the list). The principal and an organization
 * admin decide and record leave; a vice principal reads. A row opens the
 * person's own leave, where a request is answered. Everyone else has no staff
 * leave to see here. The school's leave is read once around today, and once
 * more for a month outside that (`useBoardLeave`). The students' leave is
 * `StudentLeave`; `useWhoseLeave` says who is offered which.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Trans, useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, useSchoolDate } from '@edforge/date-utils'
import { useDockPlace } from '@edforge/config/dock-place'
import { EmptyLine, ErrorState, InlineAlert, MobilePageFrame, NoAccess, OfflineLine, QueueListSkeleton, QueueMonthSkeleton, QueueSplit, cn, useIsPhone, useOnlineStatus, useQueueDevice } from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolDays } from '../hooks/usePeopleData'
import { useBoardLeave } from '../hooks/useBoardLeave'
import { useRecordLeave } from '../hooks/useLeaveDecisions'
import { useStaffRights } from '../hooks/useStaffRights'
import { useWhoseLeave } from '../hooks/useWhoseLeave'
import { MANY_WAITING, awayRows, calendarKindOf, departmentsOf, inDepartment, leaveEnd, leaveGroups, leaveRows, leaveStart, leaveSummary, monthLabel, monthName, schoolMonthOf, waitingRows, type LeaveRow, type LeaveSearch } from '../lib/people'
import { LeaveFrame, type WhoseChoice } from '../components/leave/LeaveFrame'
import { AwayToday, LeaveByWeek, WaitingList } from '../components/leave/LeaveLists'
import { LeaveGrid, LeaveMonth } from '../components/leave/LeaveMonth'
import { useLeaveWords } from '../components/leave/leave-words'
import { StudentLeave } from '../components/leave/StudentLeave'
import { RecordLeave, type RecordLeaveInput } from '../components/leave/RecordLeave'
import { PhoneRecordLeave } from './phone/PhoneRecordLeave'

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
  // A phone reads this month alone: its frame has no way to another.
  const month = useMemo(() => (phone || !search.month ? now : schoolMonthOf(search.month, kind)), [phone, search.month, now, kind])
  const schoolDays = useSchoolDays(schoolId)
  const read = useBoardLeave(schoolId, month, today, true)
  const roster = usePeopleRoster(schoolId, { leave: true })
  const recorder = useRecordLeave()
  const { forget } = recorder
  const recording = !!search.rec && canDecideLeave
  useEffect(() => {
    if (!recording) forget()
  }, [recording, forget])

  const set = (patch: Partial<LeaveSearch>) => void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const record = () => set({ rec: true, who: undefined, day: undefined })
  const closeRecord = () => set({ rec: undefined, who: undefined, day: undefined })
  const save = async (input: RecordLeaveInput) => {
    if (await recorder.submit(input, true)) closeRecord()
  }

  const { leaves, closures } = read
  const rows = useMemo(() => leaveRows({ leaves, today, schoolDays, closures }), [leaves, today, schoolDays, closures])
  const waiting = waitingRows(rows)
  const away = awayRows(rows)
  const sums = leaveSummary(rows, now)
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
  // On an iPad the dock carries Record leave, except under an error, where the header does.
  const offDock = device === 'ipad' && failed
  useDockPlace({ shape: 'list', kind: 'Leave', asks, jobs: canDecideLeave && !offDock && online ? { 'Record leave': { onPress: record, icon: Plus } } : {} })

  const sub =
    failed || loading || nothing
      ? localDigits(monthLabel(now, locale), i18n.language)
      : [
          t('leaveBoard.sub.waiting', { n: n(sums.waiting) }),
          t('leaveBoard.sub.away', { n: n(sums.awayToday) }),
          t('leaveBoard.sub.month', { n: n(sums.month) }),
        ].join(' · ')
  const monthProps = { month, today, rows: rows.filter(inDept), schoolDays, closures, closuresKnown: read.closuresKnown(month.from, month.to) }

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
        {!online && read.asOf && <OfflineLine offline savesHere={false} note={t('leaveBoard.offline')} className="mb-3" asOf={formatSchoolTime(new Date(read.asOf), { language: i18n.language })} />}
        {read.truncated && <InlineAlert variant="warning" className="mb-5">{t('leaveBoard.truncated')}</InlineAlert>}
      </>
    )
    if (nothing && !recording) {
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
        <WaitingList rows={waiting} decides={canDecideLeave} daysKnown={(r) => read.closuresKnown(leaveStart(r.leave), leaveEnd(r.leave))} photoOf={photoOf} />
        {phone ? <LeaveByWeek groups={leaveGroups(rows, now, today)} month={monthName(now, locale)} photoOf={photoOf} /> : <AwayToday rows={away} photoOf={photoOf} />}
      </>
    )
    return (
      <>
        {notes}
        {waiting.length > MANY_WAITING && (
          <p className="m-0 mb-5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))] [&_b]:font-semibold [&_b]:tabular-nums [&_b]:text-[rgb(var(--text-primary))]">
            <Trans t={t} i18nKey="leaveBoard.many" values={{ waiting: n(sums.waiting), away: n(sums.awayToday) }} components={{ b: <b /> }} />
          </p>
        )}
        <QueueSplit
          list={list}
          board={
            recording ? (
              <RecordLeave key={search.who ?? ''} people={roster.rows} busy={recorder.busy} defaultDay={search.day} defaultStaffId={search.who} onClose={closeRecord} onSave={(input) => void save(input)} />
            ) : (
              <LeaveMonth {...monthProps} departments={departments} dept={dept} view={search.view} set={set} photoOf={photoOf} />
            )
          }
        />
      </>
    )
  }

  const action = canDecideLeave && !phone && (device === 'desktop' || offDock) && !recording && (
    <button type="button" className={cn('mt-3', asks ? QUIET_BUTTON : 'ef-btn filled')} aria-disabled={!online || undefined} onClick={online ? record : undefined}>
      <Plus aria-hidden="true" />
      {t('leaveBoard.record.open')}
    </button>
  )
  return <LeaveFrame sub={sub} action={action} whose={whose}>{body()}</LeaveFrame>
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
    const refused = <NoAccess page={t('leaveBoard.title')} title={t('leaveBoard.noAccess')} who={t('leaveBoard.leadsOnly')} />
    return phone ? <MobilePageFrame chrome="root" title={t('leaveBoard.title')}>{refused}</MobilePageFrame> : refused
  }
  const value = options.find((o) => o === search.whose) ?? options[0]!
  const whose: WhoseChoice = {
    options,
    value,
    picked,
    onChange: (next) => {
      picked.current = true
      void navigate({ to: '/leave', search: { whose: next === 'students' ? next : undefined, month: search.month }, replace: true })
    },
  }
  if (value === 'students') return <StudentLeave schoolId={schoolId} whose={whose} />
  return phone && search.rec ? <PhoneRecordLeave /> : <StaffLeave whose={whose} />
}
