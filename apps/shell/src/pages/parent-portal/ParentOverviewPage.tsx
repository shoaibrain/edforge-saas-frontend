/**
 * Parent Portal — Home / Overview Page (v2)
 *
 * Editorial home page with intelligent, humanized data presentation.
 *
 * Architecture:
 *   - All hooks called at the top before any conditional return (React rules)
 *   - Derived insights via portal-shared/insights.ts produce humanized
 *     greetings, stat subtitles, and contextual empty states
 *   - Each section gets its own WidgetErrorBoundaryV2 so one failing section
 *     doesn't break the whole page
 *   - Icons and colored chips on stat cards match the editorial palette
 *
 * Data flow:
 *   useParentChildren → activeChild → studentId
 *   usePortalStudentGrades, usePortalAttendanceSummary, useStudentSections,
 *   useStudentClasswork, useInvoices, usePortalStudentFamily → all in parallel via TanStack Query
 *
 * Inline apiGet migration: removes the inline apiGet calls from v1.
 */

import { GraduationCap, CalendarCheck2, FileText, Wallet } from 'lucide-react'
import { useCurrency } from '@edforge/types/use-currency'
import { WidgetErrorBoundaryV2 } from '@edforge/ui'
import { StatStrip, type StatStripItem } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'
import { useSettings, useShell } from '../../lib/shell-context'
import { useParentPortal } from './ParentPortalLayout'
import { LeaveTodayRow } from './leave/LeaveTodayRow'
import { usePortalStudentGrades } from '../../hooks/usePortalStudentGrades'
import { usePortalAttendanceSummary } from '../../hooks/usePortalStudentAttendance'
import { useStudentSections } from '../../hooks/useStudentSections'
import { usePortalShiftDay } from '../../hooks/usePortalShiftDay'
import { usePortalGradingPeriods } from '../../hooks/usePortalCurrentAcademicYear'
import { useStudentClasswork } from '../../hooks/useStudentClasswork'
import { FormsTodayRow } from './forms/FormsTodayRow'
import { useAllStudentInvoices } from '../../hooks/useAllStudentInvoices'
import { nextReportCard } from '../../lib/shift-day'
import { NoActiveChild } from '../portal-shared/NoActiveChild'
import { HeroGreeting } from '../portal-shared/HeroGreeting'
import { TodayTimeline } from '../portal-shared/TodayTimeline'
import { AssignmentList } from '../portal-shared/AssignmentList'
import { BillingCallout } from './sections/BillingCallout'
import { FamilyCard } from './sections/FamilyCard'
import {
  timeOfDayGreeting,
  isWeekend,
  deriveGpaInsight,
  deriveAttendanceInsight,
  deriveAssignmentsInsight,
  deriveBalanceInsight,
  deriveHeroNarrative,
  todayEmptyMessage,
  assignmentsEmptyMessage,
} from '../portal-shared/insights'

// ============================================================================
// COMPONENT
// ============================================================================

export default function ParentOverviewPage() {
  const { activeChild } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useSettings()
  const { format: formatCurrency } = useCurrency(settings)
  const { activeSchoolYear } = useShell()
  const user = useAuthStore((s) => s.user)
  const parentFirstName = user?.displayName?.split(' ')[0]
    ?? (user as { firstName?: string } | null)?.firstName
    ?? 'there'

  // Derive params with optional chaining — hooks below have enabled guards
  const studentId = activeChild?.studentId ?? ''
  const schoolId = activeSchoolId ?? activeChild?.schoolId ?? ''
  const academicYearId = activeSchoolYear?.id

  // ---- ALL hooks called BEFORE any conditional return (React hooks rules) ----
  const { data: grades, isLoading: gradesLoading, isError: gradesError, refetch: refetchGrades } =
    usePortalStudentGrades(studentId, schoolId, { academicYearId })
  const { data: attendance, isLoading: attendanceLoading, isError: attendanceError, refetch: refetchAttendance } =
    usePortalAttendanceSummary(studentId, schoolId, { academicYearId })
  const { data: sections, isLoading: sectionsLoading } =
    useStudentSections(studentId, schoolId, { academicYearId })
  const today = usePortalShiftDay(schoolId, activeChild?.gradeLevel)
  const { data: gradingPeriods } = usePortalGradingPeriods(schoolId, academicYearId ?? '')
  const resultDate = nextReportCard(gradingPeriods ?? [], today.date)?.date ?? null
  const sectionIds = sections?.map((s) => s.sectionId) ?? []
  const { data: classwork, isLoading: classworkLoading } =
    useStudentClasswork(sectionIds, schoolId)
  const {
    data: invoices,
    isLoading: invoicesLoading,
    error: invoicesError,
    refetch: refetchInvoices,
    isPartialError: invoicesPartialError,
  } = useAllStudentInvoices(schoolId, studentId)
  const hasIncompleteBalance = invoicesLoading || Boolean(invoicesError) || invoicesPartialError

  // Guard: no child selected (parent has multiple children but none active)
  if (!activeChild) return <NoActiveChild />

  // ---- Derive humanized insights from raw data ----
  const childName = activeChild.firstName
  const courseCount = sections?.length ?? 0
  const gradedCount = grades?.grades?.filter((g) => g.letterGrade != null).length ?? 0
  const allInvoices = Array.isArray(invoices) ? invoices : (invoices?.items ?? [])
  const isWeekendDay = isWeekend({
    timeZone: settings?.timezone,
    calendarSystem: settings?.calendarSystem,
    today: today.date,
  })

  const gpaInsight = deriveGpaInsight(
    grades?.gpa?.cumulativeGpa,
    gradedCount,
    courseCount
  )
  const attendanceInsight = deriveAttendanceInsight(
    attendance?.attendanceRate,
    attendance?.absentDays,
    attendance?.totalDays
  )
  const assignmentsInsight = deriveAssignmentsInsight(classwork)
  const balanceInsight = deriveBalanceInsight(allInvoices, formatCurrency)

  const heroNarrative = deriveHeroNarrative({
    childName,
    attendanceRate: attendance?.attendanceRate,
    absentDays: attendance?.absentDays,
    courseCount,
    hasAssignmentsDue: assignmentsInsight.display !== '0',
    isWeekendDay,
  })

  // ---- Build stat strip items with icons, colored chips, contextual subtitles ----
  const statItems: StatStripItem[] = [
    {
      label: 'Overall GPA',
      value: gpaInsight.display,
      subtitle: gpaInsight.subtitle,
      icon: <GraduationCap size={18} />,
      iconBgColor: 'rgb(var(--state-info-bg))',  // soft indigo
      iconColor: 'rgb(var(--state-info-fg))',
      loading: gradesLoading,
      error: gradesError,
      onRetry: () => refetchGrades(),
    },
    {
      label: 'Attendance',
      value: attendanceInsight.display,
      subtitle: attendanceInsight.subtitle,
      icon: <CalendarCheck2 size={18} />,
      iconBgColor: 'rgb(var(--state-success-bg))',  // soft sage
      iconColor: 'rgb(var(--state-success-fg))',
      loading: attendanceLoading,
      error: attendanceError,
      onRetry: () => refetchAttendance(),
    },
    {
      label: 'Assignments due',
      value: assignmentsInsight.display,
      subtitle: assignmentsInsight.subtitle,
      icon: <FileText size={18} />,
      iconBgColor: 'rgb(var(--state-warning-bg))',     // soft butter
      iconColor: 'rgb(var(--state-warning-fg))',
      loading: classworkLoading || sectionsLoading,
    },
    {
      label: 'Balance due',
      value: hasIncompleteBalance ? '—' : balanceInsight.display,
      subtitle: invoicesLoading
        ? 'Loading…'
        : invoicesError || invoicesPartialError
          ? 'Could not load all invoices'
          : balanceInsight.subtitle,
      icon: <Wallet size={18} />,
      iconBgColor: 'rgb(var(--state-danger-bg))',   // soft terracotta
      iconColor: 'rgb(var(--state-danger-fg))',
      loading: invoicesLoading,
      error: Boolean(invoicesError) || invoicesPartialError,
      onRetry: () => void refetchInvoices(),
    },
  ]

  const todayLoading = sectionsLoading || today.isLoading

  return (
    <div className="px-7 py-8 space-y-10 max-w-5xl mx-auto">
      {/* Hero — eyebrow + serif greeting + italic narrative.
           Greeting addresses the parent, narrative is about the child. */}
      <WidgetErrorBoundaryV2>
        <HeroGreeting
          name={parentFirstName}
          eyebrow={timeOfDayGreeting(settings?.timezone)}
          contextLineEmphasis={heroNarrative}
          contextLine={
            courseCount > 0
              ? `${courseCount} ${courseCount === 1 ? 'course' : 'courses'} this term${
                  attendance?.attendanceRate != null
                    ? ` · ${Math.round(attendance.attendanceRate)}% attendance`
                    : ''
                }.`
              : undefined
          }
          loading={gradesLoading && attendanceLoading && sectionsLoading}
          staggerIndex={0}
        />
      </WidgetErrorBoundaryV2>

      <LeaveTodayRow childFirstName={childName} />

      {/* Stat strip — 4 tiles with icons, values, and contextual subtitles */}
      <WidgetErrorBoundaryV2>
        <div className="animate-fade-in stagger-2">
          <StatStrip items={statItems} />
        </div>
      </WidgetErrorBoundaryV2>

      <FormsTodayRow schoolId={activeChild?.schoolId} />

      {/* Today timeline — schedule for today with humanized empty state */}
      <WidgetErrorBoundaryV2>
        <TodayTimeline
          profile={today.profile}
          sections={sections}
          loading={todayLoading}
          error={today.isError}
          onRetry={() => void today.refetch()}
          now={today.now}
          today={today.date}
          resultDate={resultDate}
          heading={`Today for ${childName}`}
          emptyMessage={todayEmptyMessage(childName, {
            timeZone: settings?.timezone,
            calendarSystem: settings?.calendarSystem,
            today: today.date,
          })}
          staggerIndex={2}
        />
      </WidgetErrorBoundaryV2>

      {/* This week's assignments — list of due items, humanized empty state */}
      <WidgetErrorBoundaryV2>
        <AssignmentList
          items={classwork}
          loading={classworkLoading}
          emptyMessage={assignmentsEmptyMessage()}
          staggerIndex={3}
          viewAllHref="/parent-portal/grades"
        />
      </WidgetErrorBoundaryV2>

      {/* Billing callout — sage gradient when current, terracotta when overdue */}
      <WidgetErrorBoundaryV2>
        <BillingCallout
          invoices={allInvoices}
          loading={hasIncompleteBalance}
          formatCurrency={formatCurrency}
          staggerIndex={4}
        />
      </WidgetErrorBoundaryV2>

      <WidgetErrorBoundaryV2>
        <FamilyCard studentId={studentId} schoolId={schoolId} staggerIndex={5} />
      </WidgetErrorBoundaryV2>
    </div>
  )
}
