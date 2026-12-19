/**
 * The Academics overview (AC-15), the road to the exam. Route trace: shell
 * academicsRoute (/academics/$) → academics indexRoute (/) →
 * routes/overview.tsx → this page.
 *
 * One headline card (days to the next exam, the school days ahead, what
 * stands in the way), then Attendance today (the Register) and Also waiting.
 * A school with no classes sees its first set-up steps. Every figure comes
 * from reads other pages share (the classes and the day's attendance, the
 * year's exams, the school calendar); one that cannot be read is left out.
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Eye } from 'lucide-react'
import { useAcadFlag, usePermission, useResourcePermissions } from '@edforge/abac'
import { navigateApp } from '@edforge/config/school-context-channel'
import { addIsoDays, formatSchoolDate, localDigits } from '@edforge/date-utils'
import { OfflineBanner, useIsPhone } from '@edforge/ui'
import { AcademicsPage, NoCurrentAcademicYearEmptyState } from '../components/common'
import { useClasses } from '../components/school/classes/useClasses'
import type { ClassRow } from '../components/school/classes/classes-model'
import { RoadCard } from '../components/overview/RoadCard'
import { AttendanceToday } from '../components/overview/AttendanceToday'
import { AlsoWaiting, type WaitingItem } from '../components/overview/AlsoWaiting'
import { CounselorView, TeacherView } from '../components/overview/PersonaViews'
import { useAttendanceOverview } from '../hooks/useAttendance'
import { SetupSteps, type SetupStep } from '../components/overview/SetupSteps'
import { gradesText } from '../components/overview/overview-text'
import { useYearExams } from '../hooks/useExams'
import { useExamBuckets } from '../hooks/useExamBuckets'
import { useExamPermissions } from '../hooks/useExamsContext'
import { useSchoolCalendarRange, useDayStatus } from '../hooks/useDayStatus'
import { useAcademicsOverview } from '../hooks/useAcademicsOverview'
import { useAttendanceReminders } from '../hooks/useAttendanceReminders'
import { blockersOf, nextExam, roadBands, roadDays, ROAD_DAYS, ROAD_DAYS_PHONE, type Blocker } from '../lib/overview/road'
import { useAcademicsI18n } from '../lib/i18n'

const k = (key: string) => `moduleOverview.today.${key}`

export function OverviewToday() {
  const { t, i18n, formatDate } = useAcademicsI18n()
  const lang = i18n.language
  const phone = useIsPhone()
  const navigate = useNavigate()
  const c = useClasses()
  const { data, rows, persona } = c
  const { schoolId, yearId, today } = data

  const canAttendance = usePermission('view', 'attendance', schoolId || undefined)
  const sched = useResourcePermissions('scheduling')
  const students = useResourcePermissions('students')
  const examPerms = useExamPermissions(schoolId)
  const examRead = useYearExams(schoolId, yearId, examPerms.view && !!yearId)
  const exams = useMemo(() => (examPerms.view ? (examRead.data?.items ?? null) : null), [examPerms.view, examRead.data])
  const buckets = useExamBuckets(exams, examPerms)

  const next = useMemo(() => (exams ? nextExam(exams, today) : null), [exams, today])
  const blockers = useMemo(() => (exams ? blockersOf(exams, next, today) : []), [exams, next, today])
  const span = phone ? ROAD_DAYS_PHONE : ROAD_DAYS
  const calendar = useSchoolCalendarRange(schoolId, today, addIsoDays(today, ROAD_DAYS - 1), !!next)
  const days = useMemo(() => roadDays(today, span, calendar.data), [today, span, calendar.data])
  const bands = useMemo(() => roadBands(days, next), [days, next])
  const closed = useDayStatus(schoolId, today, data.dayKnown && !data.schoolDay)

  const remindOn = useAcadFlag('acadStaffReminders') && persona === 'lead'
  const reminders = useAttendanceReminders(schoolId)
  const [reminded, setReminded] = useState<ReadonlySet<string>>(new Set())
  const remind = useCallback(
    (targets: readonly ClassRow[]) => {
      if (targets.length === 0) return
      reminders.mutate(
        {
          sectionIds: targets.map((r) => r.id),
          date: today,
          text: { subject: t('school.classrooms.remind.subject'), body: t('school.classrooms.remind.body') },
        },
        {
          onSuccess: (r) => {
            if (r.sent > 0) {
              toast.success(t('school.classrooms.remind.sent', { count: r.sent }))
              setReminded((prev) => new Set([...prev, ...targets.map((x) => x.id)]))
            }
            if (r.limited > 0) toast.info(t('school.classrooms.remind.limited', { count: r.limited }))
            if (r.forbidden) toast.error(t('school.classrooms.remind.leaderOnly'))
            if (r.failed > 0) toast.error(t('school.classrooms.remind.failed', { count: r.failed }))
          },
        },
      )
    },
    [reminders, today, t],
  )

  const openExam = useCallback(
    (examId: string, search: Record<string, string>) => void navigate({ to: '/exams/$examId', params: { examId }, search: search as never }),
    [navigate],
  )
  const actionOf = (b: Blocker) =>
    b.kind === 'marks'
      ? examPerms.view
        ? () => openExam(b.exam.examId, { tab: 'marks', marks: 'todo' })
        : undefined
      : examPerms.edit
        ? () => openExam(b.exam.examId, { tab: 'subjects' })
        : undefined

  // Every section shows in the same frame (UAT F3): the Register and the road's closures
  // wait with the rest instead of landing above what is already drawn.
  const attendanceShown = canAttendance && persona !== 'teacher'
  const loading =
    data.loading ||
    (examPerms.view && !!yearId && examRead.isLoading) ||
    (attendanceShown && !!data.dayLoading) ||
    (!!next && calendar.isLoading) ||
    (data.dayKnown && !data.schoolDay && closed === undefined)
  const unread = !loading && !data.error && !data.ready
  const empty = !loading && !data.error && data.ready && data.hasYear && rows.length === 0 && persona !== 'teacher'
  const alerts = useAttendanceOverview({ schoolId, academicYearId: yearId, date: today, enabled: persona === 'counselor' && !!yearId })
  const overview = useAcademicsOverview(empty ? schoolId : null, empty ? yearId : undefined)

  const digits = (s: string) => localDigits(s, lang)
  const marksItems: WaitingItem[] = blockers
    .filter((b) => b.kind === 'marks')
    .map((b) => ({
      id: b.id,
      title: t(k('blocker.marks'), { count: b.left, n: digits(String(b.left)), exam: b.exam.examName }),
      sub: gradesText(b.exam.gradeLevels, t, digits, lang),
      action: examPerms.view
        ? {
            label: t(k('blocker.marksGo'), { count: b.left, n: digits(String(b.left)) }),
            icon: Eye,
            onPress: () => openExam(b.exam.examId, { tab: 'marks', marks: 'todo' }),
          }
        : undefined,
    }))
  const waiting: WaitingItem[] = [
    ...(next ? [] : marksItems),
    ...(examPerms.publishCards
      ? (exams ?? [])
          .filter((e) => buckets.readyIds.includes(e.examId))
          .map((e) => ({
            id: `ready:${e.examId}`,
            title: t(k('also.ready'), { exam: e.examName }),
            sub: gradesText(e.gradeLevels, t, digits, lang),
            action: { label: t(k('also.readyGo')), icon: Eye, onPress: () => openExam(e.examId, { tab: 'cards' }) },
          }))
      : []),
  ]

  const steps: SetupStep[] = [
    { id: 'classes', done: false, onGo: sched.create ? () => navigateApp('/academics/setup/classes') : undefined },
    { id: 'students', done: (overview.totalEnrolled ?? 0) > 0, onGo: students.create ? () => void navigate({ to: '/students/import' }) : undefined },
    { id: 'exam', done: (exams?.length ?? 0) > 0, onGo: examPerms.create ? () => void navigate({ to: '/exams/new', search: {} as never }) : undefined },
  ]

  const asOf = data.dayReadAt ? localDigits(formatDate(new Date(data.dayReadAt), { hour: 'numeric', minute: '2-digit' }), lang) : null
  const sub = [formatSchoolDate(today, 'weekday', { language: lang }), c.termName].filter(Boolean).join(' · ')
  const noYear = !data.yearsLoading && !data.hasYear && !data.error

  return (
    <AcademicsPage
      title={t(k('title'))}
      sub={sub}
      state={data.error || unread ? 'error' : loading ? 'loading' : 'ready'}
      errorTitle={t(k('failed'))}
      onRetry={data.retry}
    >
      <div data-page="academics-overview" className="flex flex-col gap-7">
        <OfflineBanner className="rounded-xl" />
        {noYear ? (
          <NoCurrentAcademicYearEmptyState />
        ) : empty ? (
          <SetupSteps steps={steps} phone={phone} onSeeAll={sched.create ? () => navigateApp('/academics/setup') : undefined} />
        ) : persona === 'counselor' ? (
          <CounselorView
            students={(alerts.data?.atRiskStudents ?? [])
              .filter((a) => a.absentDays >= 5)
              .map((a) => ({ id: a.studentId, name: a.studentName, grade: a.gradeLevel, rate: a.attendanceRate, absentDays: a.absentDays }))}
            total={(alerts.data?.atRiskStudents ?? []).filter((a) => a.absentDays >= 5).length}
            onSeeAll={() => void navigate({ to: '/students', search: { check: 'low_attendance' } as never })}
            onOpen={(id) => void navigate({ to: '/students/$studentId', params: { studentId: id } as never })}
          />
        ) : persona === 'teacher' ? (
          <>
            <TeacherView
              rows={rows}
              onTakeAttendance={(r) =>
                void navigate({ to: '/classrooms/$sectionId', params: { sectionId: r.id }, search: { tab: 'progress', mode: 'attendance' } as never })
              }
              onOpenClass={(r) => void navigate({ to: '/classrooms/$sectionId', params: { sectionId: r.id }, search: {} as never })}
            />
            <AlsoWaiting items={marksItems} title={t(k('persona.marksToFinish'))} />
          </>
        ) : (
          <>
            {next && <RoadCard exam={next} today={today} days={days} bands={bands} blockers={blockers} phone={phone} actionOf={actionOf} />}
            {attendanceShown && data.dayKnown && (
              <AttendanceToday
                rows={rows}
                open={data.schoolDay}
                closedName={closed?.name ?? null}
                asOf={asOf}
                canRemind={remindOn}
                reminded={reminded}
                onRemind={remind}
                onSeeWaiting={() => void navigate({ to: '/classrooms', search: { today: 'not' } as never })}
              />
            )}
            <AlsoWaiting items={waiting} />
          </>
        )}
      </div>
    </AcademicsPage>
  )
}
