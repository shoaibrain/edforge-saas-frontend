import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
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
    act(() => today.focus())
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(grid.querySelector('[data-ad="2026-12-02"]'))
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(grid.querySelector('[data-ad="2026-12-09"]'))
  })
})

function Controlled({ onMonthChange }: { onMonthChange?: (ym: string) => void }) {
  const [ym, setYm] = useState('2026-12')
  return (
    <AttendanceMonthHeat
      yearMonth={ym}
      monthLabel={ym}
      days={ym === '2026-12' ? days : []}
      onMonthChange={(next) => { onMonthChange?.(next); setYm(next) }}
    />
  )
}

const cell = (ad: string) => document.querySelector<HTMLButtonElement>(`[data-ad="${ad}"]`)!

describe('AttendanceMonthHeat roving grid (#1209)', () => {
  it('moves the one tab stop with focus', async () => {
    render(<Controlled />)
    act(() => cell('2026-12-03').focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(cell('2026-12-04'))
    const stops = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-ad]')).filter((b) => b.tabIndex === 0)
    expect(stops).toEqual([cell('2026-12-04')])
  })

  it('Home and End go to the week\'s ends inside the month', async () => {
    render(<Controlled />)
    // 1 Dec 2026 is a Tuesday: the first row starts with November days.
    act(() => cell('2026-12-03').focus())
    await userEvent.keyboard('{Home}')
    expect(document.activeElement).toBe(cell('2026-12-01'))
    await userEvent.keyboard('{End}')
    expect(document.activeElement).toBe(cell('2026-12-05'))
    await userEvent.keyboard('{ArrowDown}{Home}')
    expect(document.activeElement).toBe(cell('2026-12-06'))
  })

  it('Page Down and Page Up change month and keep the day', async () => {
    const onMonthChange = vi.fn()
    render(<Controlled onMonthChange={onMonthChange} />)
    act(() => cell('2026-12-03').focus())
    await userEvent.keyboard('{PageDown}')
    expect(onMonthChange).toHaveBeenLastCalledWith('2027-01')
    expect(document.activeElement).toBe(cell('2027-01-03'))
    await userEvent.keyboard('{PageUp}')
    expect(onMonthChange).toHaveBeenLastCalledWith('2026-12')
    expect(document.activeElement).toBe(cell('2026-12-03'))
  })

  it('an arrow past the 1st turns to the previous month on its last day', async () => {
    const onMonthChange = vi.fn()
    render(<Controlled onMonthChange={onMonthChange} />)
    act(() => cell('2026-12-01').focus())
    await userEvent.keyboard('{ArrowLeft}')
    expect(onMonthChange).toHaveBeenLastCalledWith('2026-11')
    expect(document.activeElement).toBe(cell('2026-11-30'))
    expect(cell('2026-11-30').tabIndex).toBe(0)
  })
})
