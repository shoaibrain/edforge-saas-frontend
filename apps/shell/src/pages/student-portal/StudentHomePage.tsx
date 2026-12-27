/**
 * Student Portal — Home Page (v2)
 *
 * Content pane: hero greeting → record rows → today timeline →
 * this week assignments. Shares section components with Parent Home.
 *
 * Enabled by scope exception §1.0 (router.tsx line 631-632 change).
 * New page — no inline apiGet calls to migrate.
 */

import { PortalLoadFailed } from '../portal-shared/PortalLoadFailed'
import { formatSchoolDate, schoolDayOf, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useNavigate } from '@tanstack/react-router'
import { OverviewSection, WidgetErrorBoundaryV2, type OverviewRow } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { v2FrameOn } from '../../config/nav-v2'
import { hasV2Page } from '../../config/nav-v2-pages'
import { useShell } from '../../lib/shell-context'
import { useStudentPortal } from './StudentPortalLayout'
import { usePortalStudentGrades } from '../../hooks/usePortalStudentGrades'
import { usePortalAttendanceSummary } from '../../hooks/usePortalStudentAttendance'
import { useStudentSections } from '../../hooks/useStudentSections'
import { usePortalShiftDay } from '../../hooks/usePortalShiftDay'
import { usePortalGradingPeriods } from '../../hooks/usePortalCurrentAcademicYear'
import { useStudentClasswork } from '../../hooks/useStudentClasswork'
import { usePublishedCards } from '../../hooks/usePortalScores'
import { nextReportCard } from '../../lib/shift-day'
import { HeroGreeting } from '../portal-shared/HeroGreeting'
import { TodayTimeline } from '../portal-shared/TodayTimeline'
import { AssignmentList } from '../portal-shared/AssignmentList'

// ============================================================================
// COMPONENT
// ============================================================================

export default function StudentHomePage() {
  const { studentId, studentProfile } = useStudentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchoolYear } = useShell()

  const schoolId = activeSchoolId ?? studentProfile.schoolId
  // Where the new Today is served, it holds the day. This page is then the record it links to, with no second timetable.
  const dayIsOnToday = v2FrameOn() && hasV2Page('today', 'student')

  return (
    <div className="px-7 py-8 space-y-10 max-w-5xl mx-auto">
      <WidgetErrorBoundaryV2>
        <HeroSection
          name={studentProfile.firstName}
          studentId={studentId}
          schoolId={schoolId}
          academicYearId={activeSchoolYear?.id}
        />
      </WidgetErrorBoundaryV2>

      <WidgetErrorBoundaryV2>
        <RecordSection
          studentId={studentId}
          schoolId={schoolId}
          academicYearId={activeSchoolYear?.id}
        />
      </WidgetErrorBoundaryV2>

      {!dayIsOnToday && (
        <WidgetErrorBoundaryV2>
          <TodaySection
            studentId={studentId}
            schoolId={schoolId}
            academicYearId={activeSchoolYear?.id}
            gradeLevel={studentProfile.gradeLevel}
          />
        </WidgetErrorBoundaryV2>
      )}

      <WidgetErrorBoundaryV2>
        <AssignmentsSection
          studentId={studentId}
          schoolId={schoolId}
        />
      </WidgetErrorBoundaryV2>
    </div>
  )
}

// ============================================================================
// SECTION COMPONENTS
// ============================================================================

function HeroSection({
  name,
  studentId,
  schoolId,
  academicYearId,
}: {
  name: string
  studentId: string
  schoolId: string
  academicYearId?: string
}) {
  const { data: grades } = usePortalStudentGrades(studentId, schoolId, { academicYearId })
  const { data: attendance } = usePortalAttendanceSummary(studentId, schoolId, { academicYearId })

  let contextLine: string | undefined
  if (grades && attendance) {
    const courseCount = grades.grades?.length ?? 0
    const rate = attendance.attendanceRate
    if (courseCount > 0 && rate != null) {
      contextLine = rate >= 90
        ? 'A steady start to the term.'
        : 'Keeping things moving.'
    }
  }

  return <HeroGreeting name={name} contextLine={contextLine} staggerIndex={0} />
}

function RecordSection({
  studentId,
  schoolId,
  academicYearId,
}: {
  studentId: string
  schoolId: string
  academicYearId?: string
}) {
  const { t } = useTranslation('portal')
  const { data: grades, isLoading: gradesLoading, isError: gradesError, refetch: refetchGrades } =
    usePortalStudentGrades(studentId, schoolId, { academicYearId })
  const { data: attendance, isLoading: attendanceLoading, isError: attendanceError, refetch: refetchAttendance } =
    usePortalAttendanceSummary(studentId, schoolId, { academicYearId })
  const { data: sections, isLoading: sectionsLoading, isError: sectionsError, refetch: refetchSections } =
    useStudentSections(studentId, schoolId, { academicYearId })
  const sectionIds = sections?.map((s) => s.sectionId) ?? []
  const { data: classwork, isLoading: classworkLoading, queries: classworkReads } =
    useStudentClasswork(sectionIds, schoolId)
  const sectionsFailed = sectionsError && !sections
  const classworkFailed = sectionsFailed || classworkReads.some((q) => q.isError && !q.data)

  const cards = usePublishedCards(studentId, schoolId)
  const card = cards.data?.items[0]
  const navigate = useNavigate()
  const today = useSchoolToday()
  const openAssignments = classwork?.filter((item) => {
    const dueDay = schoolDayOf(item.dueDate)
    return dueDay != null && dueDay >= today
  }).length ?? 0

  const row = (key: string, title: string, value: string, loading: boolean, failed: boolean, retry?: () => void): OverviewRow => ({
    key,
    title,
    value: loading ? '…' : failed ? '—' : value,
    ...(failed && { sub: t('empty.retry'), onSelect: retry }),
  })
  const rows = [
    row('gpa', t('stats.gpa'), grades?.gpa?.cumulativeGpa != null ? `${grades.gpa.cumulativeGpa.toFixed(2)} / 4.00` : '—', gradesLoading, gradesError, () => void refetchGrades()),
    row('attendance', t('stats.attendanceRate'), attendance?.attendanceRate != null ? `${Math.round(attendance.attendanceRate)}%` : '—', attendanceLoading, attendanceError, () => void refetchAttendance()),
    row('courses', t('stats.activeCourses'), sections ? String(sections.length) : '—', sectionsLoading, sectionsFailed, () => void refetchSections()),
    row('assignments', t('stats.openAssignments'), String(openAssignments), classworkLoading || sectionsLoading, classworkFailed, () => {
      void refetchSections()
      classworkReads.forEach((q) => q.isError && void q.refetch())
    }),
  ]
  // The published report card has no other way in from here. No row until there is one.
  if (cards.isError && !cards.data) {
    rows.push(row('report', t('myScores.card'), '', false, true, () => void cards.refetch()))
  } else if (card) {
    rows.push({
      key: 'report',
      title: t('myScores.card'),
      value: card.publishedAt ? formatSchoolDate(card.publishedAt, 'monthDay') : '',
      onSelect: () => void navigate({ to: '/academics/exams/$examId', params: { examId: 'mine' } }),
    })
  }

  return (
    <div className="animate-fade-in stagger-2">
      <OverviewSection title={t('stats.title')} rows={rows} />
    </div>
  )
}

function TodaySection({
  studentId,
  schoolId,
  academicYearId,
  gradeLevel,
}: {
  studentId: string
  schoolId: string
  academicYearId?: string
  gradeLevel?: string
}) {
  const { t } = useTranslation('portal')
  const { data: sections, isLoading: sectionsLoading, isError: sectionsError, refetch: refetchSections } =
    useStudentSections(studentId, schoolId, { academicYearId })
  const today = usePortalShiftDay(schoolId, gradeLevel)
  const { data: periods } = usePortalGradingPeriods(schoolId, academicYearId ?? '')
  const resultDate = nextReportCard(periods ?? [], today.date)?.date ?? null

  return (
    <TodayTimeline
      profile={today.profile}
      sections={sections}
      loading={today.isLoading || sectionsLoading}
      error={today.isError || (sectionsError && !sections)}
      onRetry={() => { void today.refetch(); void refetchSections() }}
      now={today.now}
      today={today.date}
      resultDate={resultDate}
      heading={t('schedule.today')}
      staggerIndex={2}
    />
  )
}

function AssignmentsSection({
  studentId,
  schoolId,
}: {
  studentId: string
  schoolId: string
}) {
  const { data: sections, isError: sectionsError, refetch: refetchSections } = useStudentSections(studentId, schoolId)
  const sectionIds = sections?.map((s) => s.sectionId) ?? []
  const { data: classwork, isLoading, queries } = useStudentClasswork(sectionIds, schoolId)

  // Part of the list would read as all of it, so one failed class fails the block.
  // A class whose refetch failed still has its list; only one with nothing fails the block.
  if ((sectionsError && !sections) || queries?.some((q) => q.isError && !q.data)) {
    return <PortalLoadFailed onRetry={() => { void refetchSections(); queries.forEach((q) => void q.refetch()) }} />
  }

  return (
    <AssignmentList items={classwork} loading={isLoading} />
  )
}
