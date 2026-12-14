/**
 * Student Portal — My Schedule Page (v2)
 *
 * Displays real enrolled sections and bell-schedule periods from backend APIs.
 * Renders an honest empty state when no timetable is published yet.
 */

import { useMemo } from 'react'
import { WidgetErrorBoundaryV2, type TimetableSlot, type TimetableClassBlock } from '@edforge/ui'
import { addIsoDays, formatSchoolDateRange, schoolToday } from '@edforge/date-utils'
import { useAcadFlag } from '@edforge/abac'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { useStudentPortal } from './StudentPortalLayout'
import { useStudentSections } from '../../hooks/useStudentSections'
import { usePortalBellSchedule, type BellSchedulePeriod } from '../../hooks/usePortalBellSchedule'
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

export default function StudentSchedulePage() {
  const { studentId, studentProfile } = useStudentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchoolYear } = useShell()
  const schoolId = activeSchoolId ?? studentProfile.schoolId

  const { data: sections, isLoading: sectionsLoading } =
    useStudentSections(studentId, schoolId, { academicYearId: activeSchoolYear?.id })
  const { data: bellSchedules, isLoading: bellLoading } =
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

  const { weekStartDate, weekRangeLabel } = useMemo(() => {
    const todayIso = schoolToday()
    const [y, m, d] = todayIso.split('-').map(Number)
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    const offsetToMonday = dow === 0 ? -6 : 1 - dow
    const monday = addIsoDays(todayIso, offsetToMonday)
    const friday = addIsoDays(monday, 4)
    return {
      weekStartDate: monday,
      weekRangeLabel: formatSchoolDateRange(monday, friday, 'medium'),
    }
  }, [])

  const datedOn = useAcadFlag('acadPortalTimetable')
  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => addIsoDays(weekStartDate, i)), [weekStartDate])
  const dated = usePortalTimetable(schoolId, weekDates[0], weekDates[6], { academicYearId: activeSchoolYear?.id, enabled: datedOn })
  const datedItems = useMemo(() => itemsForStudent(dated.data?.items ?? [], studentId), [dated.data, studentId])
  const showDated = datedOn && datedItems.length > 0

  const courseCount = sections?.length ?? 0
  const hasTimetableContent = timetableSlots.length > 0 && timetableBlocks.length > 0

  return (
    <div className="fp-content">
      {/* Header */}
      <div className="flex items-start justify-between mb-12">
        <div style={{ maxWidth: 540 }}>
          <h1 className="fp-page-title mb-4">
            My <em>Schedule</em>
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
            {loading
              ? 'Loading your schedule...'
              : courseCount > 0
                ? `${courseCount} enrolled ${courseCount === 1 ? 'course' : 'courses'} this term.`
                : 'No timetable has been published for you yet.'}
          </p>
        </div>
      </div>

      {/* Week Title */}
      <div className="flex items-center justify-between mb-6">
        <h2 style={{ fontFamily: 'var(--fp-font-display)', fontSize: 24, fontWeight: 500, color: 'var(--fp-ink)' }}>
          This week{' '}
          <em style={{ fontStyle: 'italic', color: 'var(--fp-ink-3)', fontWeight: 400 }}>
            {weekRangeLabel}
          </em>
        </h2>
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
                : 'No timetable published yet. Your classes will appear here once scheduled by your school.'}
            </span>
          </div>
        )}
      </WidgetErrorBoundaryV2>

      {/* Enrolled courses */}
      <div className="mt-16">
        <div className="flex justify-between items-end mb-6">
          <h2 style={{ fontFamily: 'var(--fp-font-display)', fontSize: 26, fontWeight: 400 }}>
            My <em style={{ fontStyle: 'italic', fontWeight: 300, color: 'var(--fp-ink-3)' }}>courses</em>
          </h2>
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              fontFamily: 'var(--fp-font-mono)',
              fontSize: 10,
              textTransform: 'uppercase',
              letterSpacing: '.1em',
              opacity: 0.7,
              cursor: 'pointer',
              background: 'transparent',
              border: 0,
              color: 'var(--fp-ink)',
            }}
          >
            Print Schedule →
          </button>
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
            {loading ? 'Loading courses...' : 'No courses assigned for the current term yet.'}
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
