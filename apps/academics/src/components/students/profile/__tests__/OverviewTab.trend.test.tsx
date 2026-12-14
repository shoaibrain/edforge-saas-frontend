/// <reference types="@testing-library/jest-dom" />
/**
 * The student Overview's attendance trend names its days in the school
 * calendar, on the chart axis and on the daily strip: BS day and month on a
 * Bikram Sambat school ("28 Kartik"), the Gregorian day on a Gregorian one.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { OverviewTab } from '../OverviewTab'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AreaChart: ({ data }: { data: ReadonlyArray<{ date: string; displayDate: string }> }) => (
    <ol aria-label="axis">
      {data.map((d) => (
        <li key={d.date}>{d.displayDate}</li>
      ))}
    </ol>
  ),
  Area: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  ReferenceLine: () => null,
}))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('../../../school/gradebook/useStudentRates', () => ({ useStudentTrends: () => ({ trends: new Map(), isLoading: false }) }))
vi.mock('../../../../hooks/useAttendance', () => ({
  useStudentAttendance: () => ({
    data: [
      // 28 Kartik and 1 Mangsir 2083 (Mangsir starts 17 Nov 2026).
      { date: '2026-11-17', status: 'absent' },
      { date: '2026-11-14', status: 'present' },
    ],
    isLoading: false,
    error: null,
  }),
  useAttendancePolicy: () => ({ data: undefined }),
}))
// The glance above the overview has its own tests (OverviewTab.attendance).
vi.mock('../StudentWeek', () => ({ StudentWeek: () => null }))
vi.mock('../DayConflictNotice', () => ({ DayConflictNotices: () => null }))
vi.mock('../RecordGlance', () => ({ RecordGlance: () => null }))
vi.mock('../phone/results', () => ({ usePublishedCards: () => ({ cards: [], isLoading: false, isError: false }) }))
vi.mock('../../../../hooks', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y1' } }),
  useGradingPeriods: () => ({ data: [], isPending: false }),
  useStudentGrades: () => ({ data: { gpa: { termGpa: 0, cumulativeGpa: 0, weightedGpa: 0 }, grades: [] }, isLoading: false, error: null }),
}))

const student = {
  studentId: 's1',
  currentGradeLevel: '1',
  currentEnrollment: { enrollmentId: 'e1', academicYearId: 'y1', gradeLevel: '1', enrollmentDate: '2026-04-14', status: 'enrolled' },
  classrooms: [{ classroomId: 'sec-1', name: '1 A', subject: 'Mathematics' }],
} as unknown as StudentProfileResponseDto

const school = (calendarSystem: 'bikram_sambat' | 'gregorian') =>
  broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem, dateFormat: 'DD/MM/YYYY' })

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-24T06:00:00.000Z'))
})

afterEach(() => resetSchoolContext())

afterAll(() => vi.useRealTimers())

describe('Student Overview, attendance trend', () => {
  it('labels the axis and the daily strip with the BS day and month on a Bikram Sambat school', () => {
    school('bikram_sambat')
    render(<OverviewTab student={student} />)
    const axis = within(screen.getByRole('list', { name: 'axis' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(axis).toEqual(['28 Kartik', '1 Mangsir'])
    expect(screen.getByTitle('28 Kartik: present')).toBeInTheDocument()
    expect(screen.queryByText(/Nov/)).not.toBeInTheDocument()
  })

  it('keeps the Gregorian day on a Gregorian school', () => {
    school('gregorian')
    render(<OverviewTab student={student} />)
    const axis = within(screen.getByRole('list', { name: 'axis' })).getAllByRole('listitem').map((li) => li.textContent)
    expect(axis).toEqual(['Nov 14', 'Nov 17'])
    expect(screen.getByTitle('Nov 14: present')).toBeInTheDocument()
  })
})
