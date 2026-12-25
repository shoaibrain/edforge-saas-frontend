/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AttendancePatterns } from '../AttendancePatterns'

vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolToday: () => '2026-12-14',
}))

describe('AttendancePatterns (FE#1093)', () => {
  it('never renders the dummy "Similar rhythm" / "COMPARED TO Q4 LAST YEAR" card even when totalDays > 20', () => {
    render(
      <AttendancePatterns
        summary={{
          studentId: 'stu-1',
          studentName: 'Maya',
          schoolId: 'sch-1',
          dateRange: { start: '2026-08-01', end: '2026-12-14' },
          totalDays: 45,
          present: 43,
          absent: 2,
          late: 0,
          excused: 0,
          halfDay: 0,
          attendanceRate: 95.5,
        }}
        records={[]}
        calendarDates={[]}
        childName="Aarav"
      />
    )

    expect(screen.getByText('No concerning patterns')).toBeInTheDocument()
    expect(screen.queryByText(/Similar rhythm/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/COMPARED TO Q4 LAST YEAR/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/no trend change/i)).not.toBeInTheDocument()
  })
})
