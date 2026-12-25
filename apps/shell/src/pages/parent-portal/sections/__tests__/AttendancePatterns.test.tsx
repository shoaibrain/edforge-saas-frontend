/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { AttendancePatterns } from '../AttendancePatterns'

vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolToday: () => '2026-12-14',
}))

initI18n()

describe('AttendancePatterns (FE#1093)', () => {
  it('never renders the dummy "Similar rhythm" / "COMPARED TO Q4 LAST YEAR" card even when totalDays > 20', () => {
    render(
      <AttendancePatterns
        summary={{
          totalDays: 45,
          presentDays: 43,
          absentDays: 2,
          lateDays: 0,
          excusedDays: 0,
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
