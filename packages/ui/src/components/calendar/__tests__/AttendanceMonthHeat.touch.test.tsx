/**
 * The month day buttons are 42px wide on an iPhone. Their tap area reaches 2px
 * further on each side on touch, which fills the 4px gap between days without
 * changing how the month looks. jsdom has no layout, so this checks the classes.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AttendanceMonthHeat } from '../AttendanceMonthHeat'

describe('AttendanceMonthHeat on touch', () => {
  it('widens every day button’s tap area', () => {
    render(<AttendanceMonthHeat yearMonth="2026-04" days={[]} monthLabel="April 2026" onMonthChange={vi.fn()} />)
    const days = screen.getByRole('grid').querySelectorAll('button[data-ad]')
    expect(days.length).toBeGreaterThan(27)
    for (const day of days) {
      expect(day).toHaveClass(
        'min-h-11',
        'touch:relative',
        'touch:after:absolute',
        'touch:after:inset-y-0',
        'touch:after:-inset-x-0.5',
        "touch:after:content-['']",
      )
    }
  })
})
