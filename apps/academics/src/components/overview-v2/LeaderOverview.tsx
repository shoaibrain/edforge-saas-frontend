/**
 * The Academics overview for the admin, principal and vice principal (design
 * academics/overview). One sentence, the line to the exams, what needs someone
 * and what waits. Attendance is here only while a class keeps someone waiting.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { usePermission } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { figureValue, useApprovalsInbox, useInquirySummary, useRemindAttendance, useStudentsEnrolled } from '@edforge/api-client/hooks'
import { localDigits, useSchoolToday } from '@edforge/date-utils'
import { readApiError } from '@edforge/api-client'
import { ErrorState, MobilePageFrame, NoAccess, OfflineBanner, PageSchoolLine, Skeleton, SkeletonRow, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { NoCurrentAcademicYearEmptyState } from '../common'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAttendanceOverview } from '../../hooks/useAttendance'
import { useCurrentAcademicYear, useGradingPeriods } from '../../hooks/useSchool'
import { useYearExams } from '../../hooks/useExams'
import { useExamPermissions } from '../../hooks/useExamsContext'
import { useAttendanceDue } from '../../hooks/useAttendanceDue'
import { useTermLine } from '../../hooks/useTermLine'
import { usePhoneClasses } from '../school/classrooms/usePhoneClasses'
import { classNames, earlyGrades } from '../school/classes/classes-model'
import { useAcademicsI18n } from '../../lib/i18n'
import { FirstSteps } from './FirstSteps'
import { useWords, type Words } from './words'
import { NeedList, type Need } from './NeedList'
import { classList, headline, nextExam, openInquiries, track, type Track } from './model'

function ExamLine({ line, from, brief, w }: { line: Track; from: string; brief: boolean; w: Words }) {
  const columns = { gridTemplateColumns: `repeat(${line.days}, minmax(0, 1fr))` }
  const exam = { gridColumn: `${line.exam[0]} / ${line.exam[1]}` }
  return (
    <div role="img" aria-label={w.t('todayIs', 'Today is {{date}}. {{line}}.', { date: w.short(from), line: line.says })} className="mb-7 pt-1">
      <div className="grid h-1.5 gap-0.75" style={columns}>
        <i className="col-start-1 row-start-1 rounded-full bg-text-primary" />
        {line.exam[0] > 2 && <i className="row-start-1 rounded-full bg-background-tertiary" style={{ gridColumn: `2 / ${line.exam[0]}` }} />}
        <i className="row-start-1 rounded-full bg-tint" style={exam} />
        <i className="row-start-1 rounded-full bg-background-tertiary" style={{ gridColumn: `${line.exam[1]} / -1` }} />
      </div>
      <div className="mt-2 grid gap-0.75 whitespace-nowrap text-phone-footnote leading-4.5 text-text-secondary" style={columns}>
        <b className="col-start-1 font-semibold text-text-primary">{w.t('today', 'Today')}</b>
        <span className="min-w-0 truncate" style={exam}>{brief ? line.brief : line.says}</span>
      </div>
    </div>
  )
}

function Loading() {
  const w = useWords()
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">{w.t('loading', 'Loading the overview…')}</p>
      <Skeleton className="mb-4 h-9 w-2/3 rounded-lg" />
      <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
        {[0, 1, 2].map((i) => <SkeletonRow key={i} index={i} kind="today" lead="tile" />)}
      </div>
    </div>
  )
}

/** Someone Academics has nothing for (the nurse): the drawn refusal under the overview's title. */
export function OverviewRefused() {
  const w = useWords()
  const today = useSchoolToday()
  const term = useTermLine()
  return (
    <NoAccess
      page={w.t('title', 'Academics')}
      line={[w.long(today), term].filter(Boolean).join(' · ')}
      title={w.t('noAccessTitle', "Academics isn't part of your work here")}
      who={w.t('noAccessWho', 'You can still open Students. Ask your school admin if you need more.')}
    />
  )
}

export function LeaderOverview() {
  const w = useWords()
  const { t, i18n } = useAcademicsI18n()
  const phone = useIsPhone()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const today = useSchoolToday()
  const canAttendance = usePermission('view', 'attendance', schoolId || undefined)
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
  const line = [w.long(today), term?.name].filter(Boolean).join(' · ')
  const exam = nextExam(exams.data?.items ?? [], today)
  const open = (to: string) => () => void navigate({ to } as never)

  // Counted as the Classes page counts them: a class under daily attendance is one register, not one per subject.
  const classes = usePhoneClasses({ ownClasses: false })
  const notMarked = canAttendance && attendance.data?.isInstructionalDay !== false ? classes.sections.filter((s) => s.today === 'notTaken') : []
  const registers = useAttendanceDue(schoolId, notMarked.length > 0)

  const perGrade = new Map<string, number>()
  for (const s of classes.sections) if (s.grade) perGrade.set(s.grade, (perGrade.get(s.grade) ?? 0) + 1)
  const early = earlyGrades(perGrade)
  const digits = (text: string) => localDigits(text, i18n.language)
  /** As the school calls it: "7 A" on a phone, "7 A, Bella Rivera" where there is room for one or two. */
  const missing = registers.due
    ? notMarked.map((s) => ({
        key: s.openId,
        name: s.grade ? classNames(s.grade, s.letter, (perGrade.get(s.grade) ?? 0) <= 1, early.has(s.grade), t, digits, i18n.language).code : (s.title ?? ''),
        teacher: s.classTeacher,
      }))
    : []
  const described = missing.length > 2 ? missing : missing.map((c) => ({ ...c, name: [c.name, c.teacher].filter(Boolean).join(', ') }))
  const canRemind = useFeature('acadAttendanceNudge')
  const remind = useRemindAttendance(schoolId)
  const [reminded, setReminded] = useState(false)

  const remindAll = () =>
    remind.mutate(
      { date: today, sectionIds: missing.slice(0, 50).map((c) => c.key) },
      {
        onSuccess: ({ results }) => {
          const sent = results.filter((r) => r.status === 'queued' || r.status === 'duplicate').length
          if (sent === results.length) {
            setReminded(true)
            toast.success(w.t('reminderSent', 'Reminder sent'))
          } else {
            toast.error(sent ? w.t('remindedSome', '{{sent}} of {{total}} reminded. The rest have no one to remind.', { sent: w.num(sent), total: w.num(results.length) }) : w.t('remindedNone', 'No one could be reminded.'))
          }
        },
        onError: () => toast.error(w.t('remindFailed', 'Couldn’t send the reminder. Try again.')),
      },
    )
  const needs: Need[] = missing.length
    ? [{
        key: 'attendance',
        when: { time: w.t('now', 'Now'), day: w.t('today', 'Today'), now: true },
        title: missing.length === 1 ? w.t('missing_one', '{{n}} class hasn’t taken attendance', { n: w.num(1) }) : w.t('missing_other', '{{n}} classes haven’t taken attendance', { n: w.num(missing.length) }),
        sub: phone ? classList(missing, w).replace(/[.।]$/, '') : classList(described, w),
        action: canRemind
          ? { label: reminded ? w.t('reminded', 'Reminded') : missing.length === 1 ? w.t('remind', 'Remind') : missing.length === 2 ? w.t('remindBoth', 'Remind both') : w.t('remindAll', 'Remind all {{n}}', { n: w.num(missing.length) }), onPress: remindAll, busy: remind.isPending, done: reminded }
          : { label: w.t('seeWhich', 'See which'), onPress: open('/classrooms') },
      }]
    : []

  const results = (inbox.data?.items ?? []).filter((i) => i.kind === 'results_publish')
  const waiting = openInquiries(inquiries.data?.byStage ?? {})
  const oldest = inquiries.data?.oldestOpenCreatedOn
  const examNamed = (id: string) => exams.data?.items.find((e) => e.examId === id)?.examName
  const also: Need[] = [
    ...results.map((r) => ({ key: r.id, title: examNamed(r.id) ? w.t('resultsReady', '{{exam}} results are ready to publish', { exam: examNamed(r.id)! }) : r.title, sub: r.since ? w.t('waitingSince', 'Waiting since {{day}}', { day: w.weekday(r.since.slice(0, 10)) }) : undefined, action: { label: w.t('checkPublish', 'Check and publish'), onPress: () => void navigate({ to: '/exams/$examId', params: { examId: r.id } } as never) } })),
    ...(waiting
      ? [{ key: 'inquiries', title: waiting === 1 ? w.t('applicationOne', '{{n}} enrollment application', { n: w.num(1) }) : w.t('applicationMany', '{{n}} enrollment applications', { n: w.num(waiting) }), sub: oldest ? w.t('oldest', 'Oldest is from {{date}}', { date: w.short(oldest) }) : undefined }]
      : []),
  ]

  const unavailable = !!attendance.data?.sectionCompletion.unavailable
  const attendanceUnread = unavailable || (canAttendance && !!yearId && (classes.error || registers.isError))
  const unchecked = [
    attendanceUnread ? w.t('attendance', 'Attendance') : '',
    inbox.state === 'failed' ? w.t('uncheckedResults', 'results waiting to publish') : '',
    inquiries.state === 'failed' ? w.t('uncheckedApplications', 'enrollment applications') : '',
  ].filter(Boolean)
  const loading = year.isLoading || (!!yearId && ((canAttendance && attendance.isLoading) || (canAttendance && (classes.loading || registers.isLoading)) || (examPerms.view && exams.isLoading)))
  const failed = year.isError || attendance.isError || exams.isError
  const refused = [year.error, attendance.error, exams.error].some((e) => readApiError(e)?.status === 403)
  /** A school with a year and no classes yet: the first thing to do stands where the list would. */
  const noClasses = attendance.data?.sectionCompletion.totalSections === 0 && !attendance.data.sectionCompletion.unavailable
  const enrolled = figureValue(students)
  const retry = () => void Promise.all([year.refetch(), attendance.refetch(), exams.refetch()])
  const body = refused ? (
    <NoAccess title={w.t('noAccessTitle', "Academics isn't part of your work here")} who={w.t('noAccessWho', 'You can still open Students. Ask your school admin if you need more.')} />
  ) : failed ? (
    <ErrorState title={w.t('errorTitle', "Today's Academics couldn't load")} description={w.t('errorBody', "The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again.")} onRetry={retry} />
  ) : year.isSuccess && !year.data ? (
    <NoCurrentAcademicYearEmptyState />
  ) : loading ? (
    <Loading />
  ) : noClasses ? (
    <FirstSteps students={enrolled === undefined || enrolled === null ? undefined : enrolled > 0} exam={exams.data ? exams.data.items.length > 0 : undefined} onAddClasses={open('/classrooms/create')} />
  ) : (
    <>
      <h2 className="ef-display mb-4 mt-1 text-3xl font-bold leading-9 tracking-[-0.02em] max-md:mb-3 max-md:mt-0 max-md:text-2xl max-md:leading-7.5">{headline(needs.length, exam, today, canAttendance && !attendanceUnread, w)}</h2>
      {unchecked.length > 0 && (
        <p role="status" className="mb-4 mt-0 text-phone-footnote text-text-secondary">
          {w.t('couldNotCheck', 'Couldn’t check just now: {{what}}.', { what: w.list(unchecked).replace(/^./, (c) => c.toUpperCase()) })}
        </p>
      )}
      {exam && <ExamLine line={track(exam, today, w)} from={today} brief={phone} w={w} />}
      {needs.length > 0 && <NeedList title={w.t('needsYou', 'Needs you')} rows={needs} lead />}
      {also.length > 0 && <NeedList title={w.t('alsoWaiting', 'Also waiting')} rows={also} />}
    </>
  )

  const banner = !online && <OfflineBanner />
  if (phone) {
    return (
      <MobilePageFrame title={w.t('title', 'Academics')} chrome="root">
        {/* One block: the frame spaces its children apart, the drawing spaces these itself. */}
        <div className="-mt-2">
          <p className="mb-3 mt-0 text-phone-subhead leading-5.5 text-text-secondary">{line}</p>
          {banner}
          {body}
        </div>
      </MobilePageFrame>
    )
  }
  return (
    <div data-page="academics-overview" className="min-h-full px-8 pb-8 pt-2">
      <h1 className="ef-display m-0 text-3xl font-[650] leading-9 touch:text-2xl touch:leading-7.5">{w.t('title', 'Academics')}</h1>
      <PageSchoolLine />
      <p className="mb-5 mt-1 text-sm text-text-secondary">{line}</p>
      {banner}
      {body}
    </div>
  )
}
