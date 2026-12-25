import { act, render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { CalendarGrid } from '../CalendarGrid'
import type { CalendarCell } from '@edforge/date-utils'

const DAY_MS = 86400000

function makeCells(n: number): CalendarCell[] {
  const cells: CalendarCell[] = []
  const start = new Date('2026-12-13T00:00:00Z')
  for (let i = 0; i < n; i++) {
    const d = new Date(start.getTime() + i * DAY_MS)
    const ad = d.toISOString().slice(0, 10)
    cells.push({
      bs: { year: 2083, month: 8, day: i + 1 },
      ad,
      inMonth: true,
      weekday: d.getUTCDay(),
    })
  }
  return cells
}

describe('CalendarGrid', () => {
  it('renders expected cell count per density and drops Saturday in strip', () => {
    const days = makeCells(14)
    const { unmount } = render(<CalendarGrid days={days} density="month" label="Month" />)
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
    unmount()

    const { unmount: u2 } = render(<CalendarGrid days={days} density="week" label="Week" />)
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
    u2()

    const { unmount: u3 } = render(<CalendarGrid days={days} density="full" label="Full" />)
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
    u3()

    const { unmount: u4 } = render(<CalendarGrid days={days} density="heat" label="Heat" />)
    expect(screen.getAllByRole('gridcell')).toHaveLength(14)
    u4()

    render(<CalendarGrid days={days} density="strip" label="Strip" />)
    const cells = screen.getAllByRole('gridcell')
    const expected = days.filter((d) => d.weekday !== 6).length
    expect(cells).toHaveLength(expected)
  })

  it('renders at most 3 dots', () => {
    const days = makeCells(1)
    const { container } = render(<CalendarGrid days={days} density="month" label="Month" marks={() => ['exam', 'event', 'due'] as const} />)
    const dots = container.querySelectorAll('[data-mark]')
    expect(dots.length).toBe(3)
    expect(container.querySelectorAll('[data-mark="exam"]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-mark="event"]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-mark="due"]')).toHaveLength(1)
  })

  it('absent heat gets underline and label, present/none do not', () => {
    const days = makeCells(2)
    const { container } = render(
      <CalendarGrid
        days={days}
        density="heat"
        label="Heat"
        heat={(d) => (d.ad === days[0].ad ? 'absent' : d.ad === days[1].ad ? 'present' : 'none')}
      />,
    )
    const absentBtn = container.querySelector(`[data-ad="${days[0].ad}"]`) as HTMLButtonElement
    const presentBtn = container.querySelector(`[data-ad="${days[1].ad}"]`) as HTMLButtonElement
    expect(absentBtn.className).toContain('underline')
    expect(absentBtn.getAttribute('aria-label')).toContain('absent')
    expect(presentBtn.className).not.toContain('underline')
    expect(presentBtn.getAttribute('aria-label')).toContain('present')
  })

  it('single selection calls onChange with AD iso', () => {
    const days = makeCells(3)
    const onChange = vi.fn()
    render(<CalendarGrid days={days} density="month" label="Month" selection="single" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /2 2026-12-14/ }))
    expect(onChange).toHaveBeenCalledWith('2026-12-14')
  })

  it('range selection two clicks sorted', () => {
    const days = makeCells(5)
    const onChange = vi.fn()
    const { rerender } = render(
      <CalendarGrid days={days} density="month" label="Month" selection="range" value={null} onChange={onChange} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /4 2026-12-16/ }))
    expect(onChange).toHaveBeenCalledWith({
      start: '2026-12-16',
      end: '2026-12-16',
    })
    rerender(
      <CalendarGrid
        days={days}
        density="month"
        label="Month"
        selection="range"
        value={{ start: '2026-12-16', end: '2026-12-16' }}
        onChange={onChange}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /2 2026-12-14/ }))
    expect(onChange).toHaveBeenLastCalledWith({
      start: '2026-12-14',
      end: '2026-12-16',
    })
  })

  it('keyboard navigation moves focus', () => {
    const days = makeCells(28)
    render(<CalendarGrid days={days} density="month" label="Month" today={days[0].ad} />)
    const first = screen.getByRole('button', { name: /1 2026-12-13/ })
    act(() => first.focus())
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-12-14')
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' })
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-12-21')
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' })
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-12-20')
    fireEvent.keyDown(document.activeElement as Element, { key: 'End' })
    expect(document.activeElement?.getAttribute('data-ad')).toBe('2026-12-26')
  })

  it('closed day has closed label and gold class, never red', () => {
    const days = makeCells(1)
    const { container } = render(<CalendarGrid days={days} density="month" label="Month" closed={() => true} />)
    const btn = container.querySelector(`[data-ad="${days[0].ad}"]`) as HTMLButtonElement
    expect(btn.getAttribute('aria-label')).toContain('closed')
    expect(btn.className).toContain('crayon-gold-soft')
    expect(btn.className).not.toMatch(/red/)
  })

  it('today has aria-current=date', () => {
    const days = makeCells(3)
    render(<CalendarGrid days={days} density="month" label="Month" today={days[1].ad} />)
    const btn = screen.getByRole('button', { name: /2 2026-12-14/ })
    expect(btn.getAttribute('aria-current')).toBe('date')
  })

  it('roving tabindex has exactly one tabIndex 0', () => {
    const days = makeCells(14)
    const { container } = render(<CalendarGrid days={days} density="month" label="Month" />)
    const buttons = container.querySelectorAll('button[data-ad]')
    const zeros = Array.from(buttons).filter((b) => (b as HTMLElement).tabIndex === 0)
    expect(zeros).toHaveLength(1)
  })

  it('prints the AD day beneath the BS day only when asked', () => {
    const days = makeCells(7)
    const { container, unmount } = render(<CalendarGrid days={days} density="month" label="Month" />)
    expect(container.querySelector('[data-ad-day]')).toBeNull()
    unmount()
    const { container: withAd } = render(<CalendarGrid days={days} density="month" label="Month" adBeneath />)
    const first = withAd.querySelector('[data-ad-day]')
    expect(first?.textContent).toBe('13')
  })
})
