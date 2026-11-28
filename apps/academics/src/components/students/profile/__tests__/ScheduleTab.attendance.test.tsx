/// <reference types="@testing-library/jest-dom" />
/**
 * The live attendance summary reads `attendanceRate: null` when no day in the
 * range has a mark. The rate tile shows "—" and no low/high alert, never NaN
 * or a 0% Critical.
 */
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { ScheduleTab } from '../ScheduleTab'

const live = vi.hoisted(() => ({ data: undefined as Record<string, unknown> | undefined }))
vi.mock('../../../../hooks/useAttendance', () => ({ useStudentAttendanceSummary: () => ({ data: live.data }) }))
vi.mock('../../../../hooks', () => ({ useRemoveStudent: () => ({ mutate: vi.fn(), isPending: false }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (k: string) => k, formatNumber: (n: number) => String(n) }) }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a> }))

const student = { studentId: 's1', classrooms: [] } as unknown as StudentProfileResponseDto
const summary = (attendanceRate: number | null, totalDays: number) => ({
  studentId: 's1', studentName: 'Asha', totalDays, present: 0, absent: totalDays, late: 0, excused: 0, halfDay: 0, attendanceRate,
  dateRange: { start: '2026-04-14', end: '2026-11-28' },
})

describe('ScheduleTab, attendance rate', () => {
  it('shows "—" and no alert when the rate is null', () => {
    live.data = summary(null, 0)
    render(<ScheduleTab student={student} />)
    expect(screen.getByText('—')).toBeInTheDocument()
    expect(screen.getByText('studentProfile.schedule.noAttendanceData')).toBeInTheDocument()
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument()
    expect(screen.queryByText(/%/)).not.toBeInTheDocument()
    expect(screen.queryByText('alerts.lowAttendance')).not.toBeInTheDocument()
    expect(screen.queryByText('performance.critical')).not.toBeInTheDocument()
  })

  it('keeps a real 0% as a critical rate with the low-attendance alert', () => {
    live.data = summary(0, 5)
    render(<ScheduleTab student={student} />)
    expect(screen.getByText('0%')).toBeInTheDocument()
    expect(screen.getByText('performance.critical')).toBeInTheDocument()
    expect(screen.getByText('alerts.lowAttendance')).toBeInTheDocument()
  })
})
