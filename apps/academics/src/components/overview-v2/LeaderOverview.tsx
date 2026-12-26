/**
 * The Academics overview for the admin, principal and vice principal (design
 * academics/overview). One sentence, the line to the exams, what needs someone
 * and what waits. Attendance is here only while a class keeps someone waiting.
 */
import { navigateApp } from '@edforge/config/school-context-channel'
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { usePermission } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { figureValue, useApprovalsInbox, useInquirySummary, useRemindAttendance, useSectionsSummary, useStudentsEnrolled } from '@edforge/api-client/hooks'
import { useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { readApiError } from '@edforge/api-client'
import { ErrorState, MobilePageFrame, NoAccess, OfflineBanner, Skeleton, SkeletonRow, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { NoCurrentAcademicYearEmptyState } from '../common'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAttendanceOverview } from '../../hooks/useAttendance'
import { useCurrentAcademicYear, useGradingPeriods } from '../../hooks/useSchool'
import { useYearExams } from '../../hooks/useExams'
import { useExamPermissions } from '../../hooks/useExamsContext'
import { useSchoolClassPeriods } from '../../hooks/useScheduleResources'
import { FirstSteps } from './FirstSteps'
import { NeedList, type Need } from './NeedList'
import { classList, firstPeriodEnded, headline, longDate, missingClasses, nextExam, openInquiries, shortDate, track, weekdayOf, type Track } from './model'

function ExamLine({ line, from, brief }: { line: Track; from: string; brief: boolean }) {
  const columns = { gridTemplateColumns: `repeat(${line.days}, minmax(0, 1fr))` }
  const exam = { gridColumn: `${line.exam[0]} / ${line.exam[1]}` }
  return (
    <div role="img" aria-label={`Today is ${shortDate(from)}. ${line.says}.`} className="mb-7 pt-1">
      <div className="grid h-1.5 gap-0.75" style={columns}>
        <i className="col-start-1 row-start-1 rounded-full bg-text-primary" />
        {line.exam[0] > 2 && <i className="row-start-1 rounded-full bg-background-tertiary" style={{ gridColumn: `2 / ${line.exam[0]}` }} />}
        <i className="row-start-1 rounded-full bg-tint" style={exam} />
        <i className="row-start-1 rounded-full bg-background-tertiary" style={{ gridColumn: `${line.exam[1]} / -1` }} />
      </div>
      <div className="mt-2 grid gap-0.75 whitespace-nowrap text-phone-footnote leading-4.5 text-text-secondary" style={columns}>
        <b className="col-start-1 font-semibold text-text-primary">Today</b>
        <span className="min-w-0 truncate" style={exam}>{brief ? line.brief : line.says}</span>
      </div>
    </div>
  )
}

function Loading() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">Loading the overview…</p>
      <Skeleton className="mb-4 h-9 w-2/3 rounded-lg" />
      <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

export function LeaderOverview() {
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const today = useSchoolToday()
  const canAttendance = usePermission('view', 'attendance', schoolId || undefined)
  const canSetUpSchool = usePermission('view', 'settings:school', schoolId || undefined)
  const canSetUpYear = usePermission('edit', 'scheduling', schoolId || undefined)
  const examPerms = useExamPermissions(schoolId)

  const year = useCurrentAcademicYear(schoolId, !!schoolId)
  const yearId = year.data?.yearId ?? ''
  const terms = useGradingPeriods(schoolId, yearId, !!yearId)
  const attendance = useAttendanceOverview({ schoolId, academicYearId: yearId, date: today, enabled: canAttendance && !!yearId })
  const exams = useYearExams(schoolId, yearId, examPerms.view && !!yearId)
  const inbox = useApprovalsInbox(schoolId)
  const inquiries = useInquirySummary(schoolId)
  const students = useStudentsEnrolled(schoolId, yearId, { canRead: attendance.data?.sectionCompletion.totalSections === 0 })

  const term = (terms.data ?? []).find((p) => p.startDate && p.endDate && p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))
  const line = [longDate(today), term?.name].filter(Boolean).join(' · ')
  const exam = nextExam(exams.data?.items ?? [], today)
  const open = (to: string) => () => void navigate({ to } as never)

  const missing = attendance.data?.isInstructionalDay === false ? [] : missingClasses(attendance.data?.sectionCompletion.sections ?? [])
  const classes = useSectionsSummary(schoolId, { date: today }, { canRead: missing.length > 0 })
  const canRemind = useFeature('acadAttendanceNudge')
  const remind = useRemindAttendance(schoolId)
  const [reminded, setReminded] = useState(false)

  const rowFor = (key: string) => classes.data?.items.find((s) => s.sectionId === key)
  /** As the school calls it: "7 A" on a phone, "7 A, Bella Rivera" where there is room. */
  const named = missing.map((c) => ({ ...c, name: rowFor(c.key)?.sectionName || c.name }))
  const described = named.map((c) => ({ ...c, name: [c.name, rowFor(c.key)?.primaryTeacherName].filter(Boolean).join(', ') }))
  const periods = useSchoolClassPeriods(schoolId, missing.length > 0)
  const timeZone = useSchoolSettings()?.timezone
  const now = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(new Date())
  const ended = firstPeriodEnded(periods.data?.items ?? [], now)
  const remindAll = () =>
    remind.mutate(
      { date: today, sectionIds: missing.slice(0, 50).map((c) => c.key) },
      {
        onSuccess: ({ results }) => {
          const sent = results.filter((r) => r.status === 'queued' || r.status === 'duplicate').length
          if (sent === results.length) {
            setReminded(true)
            toast.success('Reminder sent')
          } else {
            toast.error(sent ? `${sent} of ${results.length} reminded. The rest have no one to remind.` : 'No one could be reminded.')
          }
        },
        onError: () => toast.error('Couldn’t send the reminder. Try again.'),
      },
    )
  const needs: Need[] = missing.length
    ? [{
        key: 'attendance',
        when: { time: 'Now', day: 'Today', now: true },
        title: missing.length === 1 ? '1 class hasn’t taken attendance' : `${missing.length} classes haven’t taken attendance`,
        sub: phone ? classList(named).replace(/\.$/, '') : [classList(described), ended].filter(Boolean).join(' '),
        action: canRemind
          ? { label: reminded ? 'Reminded' : missing.length === 1 ? 'Remind' : missing.length === 2 ? 'Remind both' : `Remind all ${missing.length}`, onPress: remindAll, busy: remind.isPending, done: reminded }
          : { label: 'See which', onPress: open('/classrooms') },
      }]
    : []

  const results = (inbox.data?.items ?? []).filter((i) => i.kind === 'results_publish')
  const waiting = openInquiries(inquiries.data?.byStage ?? {})
  const examNamed = (id: string) => exams.data?.items.find((e) => e.examId === id)?.examName
  const also: Need[] = [
    ...results.map((r) => ({ key: r.id, title: examNamed(r.id) ? `${examNamed(r.id)} results are ready to publish` : r.title, sub: r.since ? `Waiting since ${weekdayOf(r.since.slice(0, 10))}` : undefined, action: { label: 'Check and publish', onPress: () => void navigate({ to: '/exams/$examId', params: { examId: r.id } } as never) } })),
    ...(waiting
      ? [{ key: 'inquiries', title: waiting === 1 ? '1 enrollment application' : `${waiting} enrollment applications` }]
      : []),
  ]

  const unavailable = !!attendance.data?.sectionCompletion.unavailable
  const unchecked = [
    unavailable ? 'Attendance' : '',
    inbox.state === 'failed' ? 'results waiting to publish' : '',
    inquiries.state === 'failed' ? 'enrollment applications' : '',
  ].filter(Boolean)
  const loading = year.isLoading || (!!yearId && ((canAttendance && attendance.isLoading) || (examPerms.view && exams.isLoading)))
  const failed = year.isError || attendance.isError || exams.isError
  const refused = [year.error, attendance.error, exams.error].some((e) => readApiError(e)?.status === 403)
  /** A school with a year and no classes yet: the first thing to do stands where the list would. */
  const noClasses = attendance.data?.sectionCompletion.totalSections === 0 && !attendance.data.sectionCompletion.unavailable
  const enrolled = figureValue(students)
  const retry = () => void Promise.all([year.refetch(), attendance.refetch(), exams.refetch()])
  const body = refused ? (
    <NoAccess title="Academics isn't part of your work here" who="You can still open Students. Ask your school admin if you need more." />
  ) : failed ? (
    <ErrorState title="Today's Academics couldn't load" description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again." onRetry={retry} />
  ) : year.isSuccess && !year.data ? (
    <NoCurrentAcademicYearEmptyState />
  ) : loading ? (
    <Loading />
  ) : noClasses ? (
    <FirstSteps students={enrolled === undefined || enrolled === null ? undefined : enrolled > 0} exam={exams.data ? exams.data.items.length > 0 : undefined} onAddClasses={open('/classrooms/create')} />
  ) : (
    <>
      <h2 className="ef-display mb-4 mt-1 text-3xl font-bold leading-9 tracking-[-0.02em] max-md:mt-0 max-md:text-2xl max-md:leading-7.5">{headline(needs.length, exam, today, canAttendance && !unavailable)}</h2>
      {unchecked.length > 0 && (
        <p role="status" className="mb-4 mt-0 text-phone-footnote text-text-secondary">
          Couldn’t check just now: {new Intl.ListFormat('en-US').format(unchecked).replace(/^./, (c) => c.toUpperCase())}.
        </p>
      )}
      {exam && <ExamLine line={track(exam, today)} from={today} brief={phone} />}
      {needs.length > 0 && <NeedList title="Needs you" rows={needs} lead />}
      {also.length > 0 && <NeedList title="Also waiting" rows={also} />}
      {(canSetUpSchool || canSetUpYear) && (
        <a
          href="/academics/setup"
          className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-tint no-underline"
          onClick={(e) => {
            e.preventDefault()
            navigateApp('/academics/setup')
          }}
        >
          School setup
        </a>
      )}
    </>
  )

  const banner = !online && <OfflineBanner />
  if (phone) {
    return (
      <MobilePageFrame title="Academics" chrome="root">
        <p className="m-0 text-phone-subhead leading-5.5 text-text-secondary">{line}</p>
        {banner}
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <div data-page="academics-overview" className="min-h-full px-8 pb-8 pt-2">
      <h1 className="ef-display m-0 text-3xl font-[650] leading-9 touch:text-2xl touch:leading-7.5">Academics</h1>
      <p className="mb-5 mt-1 text-sm text-text-secondary">{line}</p>
      {banner}
      {body}
    </div>
  )
}
