/**
 * Parent Portal — Child's Schedule Page (v2)
 *
 * Displays real enrolled sections and bell-schedule periods from backend APIs.
 * When no bell schedule or section assignments exist yet, renders an honest
 * empty state with zero hard-coded demo rows or school names (PB-edforge-002 AC-1).
 */

import { useMemo } from 'react'
import { WidgetErrorBoundaryV2, type TimetableSlot, type TimetableClassBlock } from '@edforge/ui'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import { Printer } from 'lucide-react'
import { useAcadFlag } from '@edforge/abac'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { useParentPortal } from './ParentPortalLayout'
import { useStudentSections } from '../../hooks/useStudentSections'
import { usePortalBellSchedule, type BellSchedulePeriod } from '../../hooks/usePortalBellSchedule'
import { NoActiveChild } from '../portal-shared/NoActiveChild'
import { PortalLoadFailed } from '../portal-shared/PortalLoadFailed'
import { PortalPickupInfo } from '../portal-shared/PortalPickupInfo'
import { PortalWeekTimetable } from '../portal-shared/PortalWeekTimetable'
import { PortalDatedWeek } from '../portal-shared/PortalDatedWeek'
import { itemsForStudent, usePortalTimetable } from '../../hooks/usePortalTimetable'
import { PortalScheduleCourseCard } from '../portal-shared/PortalScheduleCourseCard'

const DAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
}

export default function ParentSchedulePage() {
  const { activeChild } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchool, activeSchoolYear } = useShell()

  if (!activeChild) return <NoActiveChild />

  const studentId = activeChild.studentId
  const schoolId = activeSchoolId ?? activeChild.schoolId

  return (
    <ParentScheduleContent
      studentId={studentId}
      schoolId={schoolId}
      childName={activeChild.firstName}
      gradeLevel={activeChild.gradeLevel}
      schoolName={activeSchool?.name}
      academicYearId={activeSchoolYear?.id}
    />
  )
}

function ParentScheduleContent({
  studentId,
  schoolId,
  childName,
  gradeLevel,
  schoolName,
  academicYearId,
}: {
  studentId: string
  schoolId: string
  childName: string
  gradeLevel?: string
  schoolName?: string
  academicYearId?: string
}) {
  const { data: sections, isLoading: sectionsLoading, isError: sectionsError, refetch: refetchSections } =
    useStudentSections(studentId, schoolId, { academicYearId })
  const { data: bellSchedules, isLoading: bellLoading, isError: bellError, refetch: refetchBells } =
    usePortalBellSchedule(schoolId)

  const loading = sectionsLoading || bellLoading

  const defaultSchedule = useMemo(() => {
    if (!bellSchedules || bellSchedules.length === 0) return null
    return bellSchedules.find((bs) => bs.isDefault && bs.isActive)
      ?? bellSchedules.find((bs) => bs.isActive)
      ?? bellSchedules[0]
  }, [bellSchedules])

  const { periodMap, timetableSlots, timetableBlocks } = useMemo(() => {
    const map = new Map<string, BellSchedulePeriod>()
    const slots: TimetableSlot[] = []
    const blocks: TimetableClassBlock[] = []

    if (!defaultSchedule) return { periodMap: map, timetableSlots: slots, timetableBlocks: blocks }

    for (const p of defaultSchedule.classPeriods) {
      map.set(String(p.periodNumber), p)
      map.set(p.classPeriodName, p)
      if (p.periodType !== 'passing') {
        slots.push({
          periodNumber: p.periodNumber,
          periodName: p.classPeriodName,
          startTime: p.startTime,
          endTime: p.endTime,
          periodType: p.periodType,
          isAcademic: p.isAcademic,
        })
      }
    }

    slots.sort((a, b) => a.periodNumber - b.periodNumber)

    if (sections) {
      for (const section of sections) {
        const period = section.periodId ? (map.get(section.periodId) ?? null) : null
        if (!period) continue
        const days = period.dayOfWeek && period.dayOfWeek.length > 0
          ? period.dayOfWeek.map(dowToNumber)
          : [1, 2, 3, 4, 5]

        for (const day of days) {
          blocks.push({
            periodNumber: period.periodNumber,
            dayOfWeek: day,
            courseName: section.courseName,
            courseCode: section.courseCode,
            room: section.room,
            teacherName: section.teacherName,
            sectionId: section.sectionId,
          })
        }
      }
    }

    return { periodMap: map, timetableSlots: slots, timetableBlocks: blocks }
  }, [defaultSchedule, sections])

  const weekStartDate = useMemo(() => {
    const todayIso = schoolToday()
    const [y, m, d] = todayIso.split('-').map(Number)
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    const offsetToMonday = dow === 0 ? -6 : 1 - dow
    return addIsoDays(todayIso, offsetToMonday)
  }, [])

  const datedOn = useAcadFlag('acadPortalTimetable')
  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => addIsoDays(weekStartDate, i)), [weekStartDate])
  const dated = usePortalTimetable(schoolId, weekDates[0], weekDates[6], { academicYearId, enabled: datedOn })
  const datedItems = useMemo(() => itemsForStudent(dated.data?.items ?? [], studentId), [dated.data, studentId])
  const showDated = datedOn && datedItems.length > 0

  const summaryLine = useMemo(() => {
    if (loading) return 'Loading schedule...'
    const courseCount = sections?.length ?? 0
    if (courseCount === 0 && !defaultSchedule) {
      return `No timetable has been published for ${childName} yet.`
    }
    const parts: string[] = []
    if (courseCount > 0) {
      parts.push(`${courseCount} enrolled ${courseCount === 1 ? 'course' : 'courses'}`)
    }
    if (defaultSchedule?.startTime && defaultSchedule?.endTime) {
      parts.push(`school hours ${formatClockTime(defaultSchedule.startTime)} – ${formatClockTime(defaultSchedule.endTime)}`)
    }
    return parts.length > 0
      ? `${parts.join(' · ')}.`
      : `Timetable details for ${childName} will appear once periods are assigned.`
  }, [loading, sections, defaultSchedule, childName])

  const hasTimetableContent = timetableSlots.length > 0 && timetableBlocks.length > 0

  if ((sectionsError && !sections) || (bellError && !bellSchedules)) {
    return (
      <div className="fp-content">
        <h1 className="fp-page-title mb-10">
          {childName}&apos;s <em>week.</em>
        </h1>
        <PortalLoadFailed onRetry={() => { void refetchSections(); void refetchBells() }} />
      </div>
    )
  }

  return (
    <div className="fp-content">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div style={{ maxWidth: 540 }}>
          <h1 className="fp-page-title mb-4">
            {childName}&apos;s <em>week.</em>
          </h1>
          <p
            style={{
              color: 'var(--fp-ink-2)',
              fontSize: 13,
              lineHeight: 1.5,
              opacity: 0.9,
              fontFamily: 'var(--fp-font-sans)',
            }}
          >
            {summaryLine}
          </p>
        </div>
      </div>

      <WidgetErrorBoundaryV2>
        <PortalPickupInfo bellSchedules={bellSchedules} />
      </WidgetErrorBoundaryV2>

      {/* Week Title & Print Action */}
      <div className="flex items-center justify-between mb-6">
        <h2 style={{ fontFamily: 'var(--fp-font-display)', fontSize: 24, fontWeight: 500, color: 'var(--fp-ink)' }}>
          This week{' '}
          {schoolName && (
            <em style={{ fontStyle: 'italic', color: 'var(--fp-ink-3)', fontWeight: 400 }}>
              at {schoolName}
            </em>
          )}
        </h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              padding: '8px 16px',
              background: 'var(--fp-paper)',
              border: '1px solid var(--fp-hairline)',
              borderRadius: 99,
              fontSize: 11,
              fontFamily: 'var(--fp-font-sans)',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      <WidgetErrorBoundaryV2>
        {showDated ? (
          <PortalDatedWeek items={datedItems} weekDates={weekDates} nonSchoolDates={dated.data?.nonSchoolDates ?? []} />
        ) : !loading && hasTimetableContent ? (
          <PortalWeekTimetable
            periods={timetableSlots}
            blocks={timetableBlocks}
            weekStartDate={weekStartDate}
          />
        ) : (
          <div
            style={{
              minHeight: 240,
              padding: 32,
              background: 'var(--fp-paper-2)',
              borderRadius: 'var(--fp-r-xl)',
              border: '1px solid var(--fp-hairline)',
              display: 'grid',
              placeItems: 'center',
              textAlign: 'center',
            }}
          >
            <span style={{ color: 'var(--fp-ink-3)', fontSize: 14 }}>
              {loading
                ? 'Loading schedule...'
                : `No timetable published yet for ${childName}. Classes will appear here once scheduled by the school.`}
            </span>
          </div>
        )}
      </WidgetErrorBoundaryV2>

      {/* Enrolled Courses */}
      <div className="mt-16">
        <div className="flex justify-between items-end mb-6">
          <h2 style={{ fontFamily: 'var(--fp-font-display)', fontSize: 26, fontWeight: 400 }}>
            Courses <em style={{ fontStyle: 'italic', fontWeight: 300, color: 'var(--fp-ink-3)' }}>&amp; teachers</em>
          </h2>
        </div>

        {!loading && sections && sections.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {sections.map((sec, idx) => {
              const period = sec.periodId ? periodMap.get(sec.periodId) : null
              const timeStr = period ? formatPeriodSchedule(period) : 'Schedule TBD'

              return (
                <PortalScheduleCourseCard
                  key={sec.sectionId}
                  courseName={sec.courseName}
                  courseCode={sec.courseCode}
                  gradeLabel={gradeLevel ? `Grade ${gradeLevel}` : undefined}
                  teacherName={sec.teacherName}
                  isAccentBlue={idx % 2 === 0}
                  timeStr={timeStr}
                  roomStr={sec.room}
                />
              )
            })}
          </div>
        ) : (
          <div
            style={{
              padding: 24,
              background: 'var(--fp-paper-2)',
              borderRadius: 'var(--fp-r-xl)',
              border: '1px solid var(--fp-hairline)',
              color: 'var(--fp-ink-3)',
              fontSize: 14,
            }}
          >
            {loading
              ? 'Loading courses...'
              : `No courses are assigned to ${childName} for the current term yet.`}
          </div>
        )}
      </div>
    </div>
  )
}

function formatClockTime(t: string): string {
  const [hRaw, mRaw] = t.split(':').map(Number)
  const h = Number.isFinite(hRaw) ? hRaw : 0
  const m = Number.isFinite(mRaw) ? mRaw : 0
  const ampm = h >= 12 ? 'pm' : 'am'
  const hr = h % 12 || 12
  return `${hr}:${String(m).padStart(2, '0')} ${ampm}`
}

function formatPeriodSchedule(period: BellSchedulePeriod): string {
  const days = period.dayOfWeek && period.dayOfWeek.length > 0
    ? period.dayOfWeek.map((d) => DAY_LABELS[dowToNumber(d)] ?? d).join(', ')
    : null
  const range = `${formatClockTime(period.startTime)}–${formatClockTime(period.endTime)}`
  return days ? `${days} · ${range}` : range
}

function dowToNumber(day: string): number {
  const map: Record<string, number> = {
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
    sunday: 7,
  }
  return map[day.toLowerCase()] ?? 1
}
