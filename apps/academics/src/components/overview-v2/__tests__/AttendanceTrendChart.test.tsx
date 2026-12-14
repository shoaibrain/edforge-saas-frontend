/**
 * The academics attendance chart draws its target line at the one attendance
 * target, the same figure as the at-risk line (S3-01, owner decision Q7).
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { ATTENDANCE_TARGET, LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }))
vi.mock('recharts', () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
  return {
    ResponsiveContainer: Box,
    AreaChart: Box,
    Area: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    ReferenceLine: ({ y }: { y: number }) => <div data-testid="target-line" data-y={y} />,
  }
})

import { AttendanceTrendChart } from '../AttendanceTrendChart'

const DATA = [
  { date: '2026-11-20', displayDate: 'Nov 20', rate: 88, present: 22, total: 25 },
  { date: '2026-11-21', displayDate: 'Nov 21', rate: 96, present: 24, total: 25 },
]

describe('AttendanceTrendChart target (S3-01)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('is one figure with the at-risk line, 90 %', () => {
    expect(ATTENDANCE_TARGET).toBe(LOW_ATTENDANCE_THRESHOLD)
    expect(ATTENDANCE_TARGET).toBe(90)
  })

  it('labels and draws the target from ATTENDANCE_TARGET', () => {
    render(<AttendanceTrendChart chartData={DATA as never} summary={{ min: 88, max: 96, avg: 92 }} isLoading={false} bare />)
    expect(screen.getByText(`${ATTENDANCE_TARGET}% target`)).toBeInTheDocument()
    expect(screen.getByTestId('target-line')).toHaveAttribute('data-y', String(ATTENDANCE_TARGET))
  })

  it('renders cleanly when a day has rate: null (#1116)', () => {
    const withGap = [
      ...DATA,
      { date: '2026-11-22', displayDate: 'Nov 22', rate: null, present: 0, absent: 0, total: 25 },
    ]
    render(<AttendanceTrendChart chartData={withGap as never} summary={{ min: 88, max: 96, avg: 92 }} isLoading={false} bare />)
    expect(screen.queryByText('0.0%')).not.toBeInTheDocument()
  })
})
