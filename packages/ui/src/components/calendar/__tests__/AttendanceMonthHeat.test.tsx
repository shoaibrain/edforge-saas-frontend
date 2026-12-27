import { act, render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { AttendanceMonthHeat, gregorianMonthCells, heatStateOf, type HeatmapDay } from '../AttendanceMonthHeat'
import { CalendarGrid } from '../CalendarGrid'

const days: HeatmapDay[] = [
  { date: '2026-04-01', dayNumber: 1, status: 'present' },
  { date: '2026-04-02', dayNumber: 2, status: 'absent' },
  { date: '2026-04-03', dayNumber: 3, status: 'none' },
  { date: '2026-04-04', dayNumber: 4, status: 'holiday' },
  { date: '2026-04-05', dayNumber: 5, status: 'late' },
  { date: '2026-04-06', dayNumber: 6, status: 'future', isToday: true },
]

function renderHeat(onMonthChange = vi.fn()) {
  return render(
    <AttendanceMonthHeat yearMonth="2026-04" days={days} monthLabel="April 2026" onMonthChange={onMonthChange} />,
  )
}

describe('AttendanceMonthHeat', () => {
  it('maps statuses to heat states; future has no fill', () => {
    expect(heatStateOf('present')).toBe('present')
    expect(heatStateOf('late')).toBe('present')
    expect(heatStateOf('excused')).toBe('present')
    expect(heatStateOf('absent')).toBe('absent')
    expect(heatStateOf('none')).toBe('none')
    expect(heatStateOf('future')).toBeUndefined()
  })

  it('builds whole weeks with out-of-month padding', () => {
    const cells = gregorianMonthCells('2026-04')
    expect(cells.length % 7).toBe(0)
    expect(cells.filter((c) => c.inMonth)).toHaveLength(30)
  })

  it('underlines absent, marks heat state and speaks a status word', () => {
    renderHeat()
    const absent = screen.getByLabelText('2 April 2026: Absent')
    expect(absent.className).toContain('underline')
    expect(absent.getAttribute('data-heat')).toBe('absent')
    expect(screen.getByLabelText('1 April 2026: Present').className).not.toContain('underline')
    expect(screen.getByLabelText('3 April 2026: Not marked yet').getAttribute('data-heat')).toBe('none')
    expect(screen.getByLabelText('5 April 2026: Late')).toBeTruthy()
  })

  it('gives today the current-date marker and closures gold', () => {
    renderHeat()
    expect(document.querySelector('[aria-current="date"]')?.getAttribute('data-ad')).toBe('2026-04-06')
    expect(screen.getByLabelText('4 April 2026: Holiday').className).toContain('crayon-gold-soft')
  })

  it('uses 44 px cells and navigation targets', () => {
    renderHeat()
    expect(screen.getByLabelText('1 April 2026: Present').className).toContain('min-h-11')
    expect(screen.getByLabelText('Next month').className).toContain('h-11')
  })

  it('navigates months by arrows', () => {
    const onMonthChange = vi.fn()
    renderHeat(onMonthChange)
    fireEvent.click(screen.getByLabelText('Next month'))
    fireEvent.click(screen.getByLabelText('Previous month'))
    expect(onMonthChange).toHaveBeenNthCalledWith(1, '2026-05')
    expect(onMonthChange).toHaveBeenNthCalledWith(2, '2026-03')
  })

  it('roves focus with arrows, Home and End', () => {
    renderHeat()
    const first = screen.getByLabelText('2 April 2026: Absent')
    act(() => first.focus())
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-04-03')
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' })
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-04-10')
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' })
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-04-05')
  })

  it('removed the old components', () => {
    const root = resolve(__dirname, '../../../../../..')
    expect(existsSync(resolve(root, 'packages/ui/src/components/AttendanceHeatmap.tsx'))).toBe(false)
    expect(existsSync(resolve(root, 'apps/shell/src/pages/portal-shared/PortalCalendarGrid.tsx'))).toBe(false)
    expect(existsSync(resolve(root, 'apps/shell/src/pages/student-portal/StudentAttendancePage.tsx'))).toBe(false)
    for (const f of ['parent-portal/ParentAttendancePage']) {
      const src = readFileSync(resolve(root, `apps/shell/src/pages/${f}.tsx`), 'utf8')
      expect(src).not.toContain('PortalCalendarGrid')
      expect(src).toContain('AttendanceMonthHeat')
    }
  })
})

describe('CalendarGrid heat step ramp', () => {
  it('fills steps 1..4 with rising strength', () => {
    const cells = gregorianMonthCells('2026-04').slice(0, 7)
    render(<CalendarGrid days={cells} density="heat" label="Collected" heat={(c) => (Number(c.ad.slice(-2)) % 4 + 1) as 1 | 2 | 3 | 4} />)
    const fills = screen.getAllByRole('button').map((b) => b.className.match(/area-finance-mark\)\/([0-9.]+)/)?.[1])
    expect(new Set(fills).size).toBeGreaterThan(1)
    expect(fills.every(Boolean)).toBe(true)
  })
})
