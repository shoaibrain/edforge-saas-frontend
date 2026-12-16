import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AttendanceMonthHeat, type HeatmapDay } from '../AttendanceMonthHeat'

const days: HeatmapDay[] = [
  { date: '2026-12-01', dayNumber: 1, status: 'present' },
  { date: '2026-12-02', dayNumber: 2, status: 'absent' },
  { date: '2026-12-03', dayNumber: 3, status: 'none', isToday: true },
]

describe('AttendanceMonthHeat keyboard (#1213)', () => {
  it('has one tabbable day and arrow keys move between days', async () => {
    render(<AttendanceMonthHeat yearMonth="2026-12" monthLabel="December 2026" days={days} onMonthChange={vi.fn()} />)
    const grid = screen.getByRole('grid', { name: 'December 2026' })
    const buttons = Array.from(grid.querySelectorAll<HTMLButtonElement>('button[data-ad]'))
    expect(buttons.filter((b) => b.tabIndex === 0)).toHaveLength(1)
    const today = grid.querySelector<HTMLButtonElement>('[data-ad="2026-12-03"]')!
    expect(today.tabIndex).toBe(0)
    today.focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(grid.querySelector('[data-ad="2026-12-02"]'))
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(grid.querySelector('[data-ad="2026-12-09"]'))
  })
})
