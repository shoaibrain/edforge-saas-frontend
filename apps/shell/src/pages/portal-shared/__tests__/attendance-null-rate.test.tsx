/// <reference types="@testing-library/jest-dom" />
/**
 * The portal attendance summary reads `attendanceRate: null` when no day has a
 * mark. The hero shows "—" and waits for records; the patterns card raises no
 * "no concerns" insight from a missing rate.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { AttendanceSummary } from '../../../hooks/usePortalStudentAttendance'
import { PortalAttendanceHero } from '../PortalAttendanceHero'
import { AttendancePatterns } from '../../parent-portal/sections/AttendancePatterns'

vi.mock('@edforge/ui', () => ({ Skeleton: () => <div data-testid="skeleton" /> }))

const summary = (attendanceRate: number | null, totalDays: number): AttendanceSummary => ({
  studentId: 'stu-1', studentName: 'Maya', schoolId: 'sch-1', halfDay: 0, dateRange: { start: '2026-08-01', end: '2026-12-14' },
  totalDays, present: totalDays, absent: 0, late: 0, excused: 0, attendanceRate,
})

describe('PortalAttendanceHero, null rate', () => {
  it('shows "—" and the awaiting line, never NaN', () => {
    render(<PortalAttendanceHero summary={summary(null, 0)} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^—$/)
    expect(screen.getByText('"Awaiting first attendance records."')).toBeInTheDocument()
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument()
  })

  it('shows the rate and its narrative when there are marks', () => {
    render(<PortalAttendanceHero summary={summary(96.4, 30)} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('96%')
    expect(screen.getByText('"Excellent attendance so far. Keep up the rhythm."')).toBeInTheDocument()
  })

  it('headlines markedRate with coveragePct in warning tone when below 100% (#1146)', () => {
    render(
      <PortalAttendanceHero
        summary={{
          ...summary(48, 10),
          markedRate: 95,
          expectedRate: 48,
          coveragePct: 50,
          recordedDays: 10,
          expectedDays: 20,
        }}
      />,
    )
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('95%')
    const cov = screen.getByText('marked on 50% of school days')
    expect(cov).toHaveClass('text-[rgb(var(--state-warning-fg))]')
  })
})

describe('AttendancePatterns, null rate', () => {
  it('raises no "no concerns" card from a null rate', () => {
    const { container } = render(<AttendancePatterns summary={summary(null, 0)} records={[]} />)
    expect(screen.queryByText('No concerning patterns')).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
  })

  it('raises it for a rate of 90% or more', () => {
    render(<AttendancePatterns summary={summary(94, 10)} records={[]} />)
    expect(screen.getByText('No concerning patterns')).toBeInTheDocument()
  })
})
