import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'
import { AttendanceTrend } from '../AttendanceTrend'

describe('AttendanceTrend', () => {
  afterEach(() => cleanup())

  it('renders an area sparkline (two paths + end dot) when series has >= 2 points', () => {
    const { container } = render(<AttendanceTrend rate={73} series={[88, 84, 79, 72, 76, 70, 73]} />)
    expect(container.querySelectorAll('svg path')).toHaveLength(2) // area + line
    expect(container.querySelector('svg circle')).toBeTruthy() // end dot
  })

  it('falls back to a bar (no spark svg) when only a rate is provided', () => {
    const { container } = render(<AttendanceTrend rate={73} />)
    // No sparkline <path>; the bar is plain divs.
    expect(container.querySelector('svg path')).toBeNull()
    expect(container.textContent).toContain('73%')
  })

  it('renders an em-dash and "no data" label when neither rate nor series is given', () => {
    const { getByLabelText, container } = render(<AttendanceTrend />)
    expect(getByLabelText('Attendance: no data')).toBeTruthy()
    expect(container.textContent).toContain('—')
  })

  it('treats a single-point series as "rate only" (no sparkline)', () => {
    const { container } = render(<AttendanceTrend series={[91]} />)
    expect(container.querySelector('svg path')).toBeNull()
    expect(container.textContent).toContain('91%')
  })

  it('colours by the one at-risk line, LOW_ATTENDANCE_THRESHOLD (S3-01)', () => {
    expect(LOW_ATTENDANCE_THRESHOLD).toBe(90)
    const danger = render(<AttendanceTrend rate={89.9} />)
    expect(danger.container.innerHTML).toContain('--crayon-red')
    expect(danger.container.innerHTML).not.toContain('--crayon-gold')
    cleanup()
    const good = render(<AttendanceTrend rate={90} />)
    expect(good.container.innerHTML).toContain('--crayon-teal')
  })

  it('exposes a descriptive aria-label including the trend direction', () => {
    const { getByRole } = render(<AttendanceTrend rate={73} series={[80, 75, 73]} trend="declining" />)
    expect(getByRole('img').getAttribute('aria-label')).toBe('Attendance 73 percent, trend declining')
  })

  it('renders a trend caret only when trend is provided', () => {
    const withTrend = render(<AttendanceTrend rate={73} trend="improving" />)
    const before = withTrend.container.querySelectorAll('svg').length
    cleanup()
    const without = render(<AttendanceTrend rate={73} />)
    const after = without.container.querySelectorAll('svg').length
    expect(before).toBeGreaterThan(after)
  })

  it('formats the percentage in the requested locale (Devanagari for ne-NP)', () => {
    const { container } = render(<AttendanceTrend rate={73} locale="ne-NP" />)
    // ne-NP renders 73 as ७३
    expect(container.textContent).toContain('७३')
  })
})
