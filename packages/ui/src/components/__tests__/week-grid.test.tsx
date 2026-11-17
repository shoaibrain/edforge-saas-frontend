import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { LockedValue, WeekGrid, type WeekBusyCell, type WeekCell } from '../guided-form'

const days = [
  { id: 'sun', label: 'Sun' },
  { id: 'mon', label: 'Mon' },
  { id: 'tue', label: 'Tue' },
]
const periods = [
  { id: 'p1', label: 'Period 1', time: '10:00' },
  { id: 'p2', label: 'Period 2', time: '10:45', breakBefore: 'Tiffin break' },
]

function Harness({
  initial = [],
  busy = [],
  unavailable = [],
  previous = [],
  onValue,
}: {
  initial?: WeekCell[]
  busy?: WeekBusyCell[]
  unavailable?: WeekCell[]
  previous?: WeekCell[]
  onValue?: (v: WeekCell[]) => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <WeekGrid
      label="Weekly timetable"
      days={days}
      periods={periods}
      value={value}
      onChange={(v) => {
        setValue(v)
        onValue?.(v)
      }}
      busy={busy}
      unavailable={unavailable}
      previous={previous}
      target={3}
      placedTitle="7C"
    />
  )
}

const cell = (name: RegExp) => screen.getByRole('button', { name })

describe('WeekGrid', () => {
  it('is a grid with day columns and period rows', () => {
    render(<Harness />)
    const grid = screen.getByRole('grid', { name: 'Weekly timetable' })
    expect(grid).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['', 'Sun', 'Mon', 'Tue'])
    expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Period 110:00', 'Period 210:45'])
    expect(screen.getByText('Tiffin break').getAttribute('aria-hidden')).toBe('true')
  })

  it('places and removes a meeting, and counts it against the target', () => {
    let last: WeekCell[] = []
    render(<Harness onValue={(v) => (last = v)} />)
    expect(screen.getByText('0 of 3 periods a week placed')).toBeTruthy()

    fireEvent.click(cell(/^Mon Period 1: Free$/))
    expect(last).toEqual([{ dayId: 'mon', periodId: 'p1' }])
    expect(cell(/^Mon Period 1: This classroom$/).getAttribute('aria-pressed')).toBe('true')
    expect(cell(/^Mon Period 1/).textContent).toBe('7CThis classroom')
    expect(screen.getByText('1 of 3 periods a week placed')).toBeTruthy()

    fireEvent.click(cell(/^Mon Period 1/))
    expect(last).toEqual([])
  })

  it('names who is busy, and reads a chosen busy cell as a clash', () => {
    render(
      <Harness
        busy={[
          { dayId: 'tue', periodId: 'p2', reason: 'teacher', label: '8A Maths' },
          { dayId: 'sun', periodId: 'p2', reason: 'room', label: '7B Nepali' },
        ]}
      />,
    )
    expect(cell(/^Tue Period 2: Teacher busy, 8A Maths$/).textContent).toBe('Teacher busy8A Maths')
    expect(cell(/^Sun Period 2: Room busy, 7B Nepali$/).getAttribute('data-kind')).toBe('room')

    fireEvent.click(cell(/^Tue Period 2/))
    const clash = cell(/^Tue Period 2/)
    expect(clash.getAttribute('data-kind')).toBe('clash')
    expect(clash.getAttribute('aria-pressed')).toBe('true')
    expect(clash.getAttribute('aria-label')).toBe('Tue Period 2: This classroom. Clash: Teacher busy, 8A Maths')
  })

  it('does not place a meeting where there is no school', () => {
    let calls = 0
    render(<Harness unavailable={[{ dayId: 'tue', periodId: 'p1' }]} onValue={() => calls++} />)
    const off = cell(/^Tue Period 1: No school$/)
    expect(off.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(off)
    expect(calls).toBe(0)
  })

  it('shows where the classroom met before an edit', () => {
    render(<Harness previous={[{ dayId: 'sun', periodId: 'p1' }]} />)
    expect(cell(/^Sun Period 1: Was here$/).getAttribute('data-kind')).toBe('previous')
  })

  it('has one tab stop and moves with the arrow keys', () => {
    render(<Harness />)
    const tabbable = screen.getAllByRole('button').filter((b) => b.tabIndex === 0)
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0].getAttribute('aria-label')).toMatch(/^Sun Period 1/)

    tabbable[0].focus()
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Mon Period 1/)
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Mon Period 2/)
    fireEvent.keyDown(document.activeElement as Element, { key: 'End' })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Tue Period 2/)
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Tue Period 2/)
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home', ctrlKey: true })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Sun Period 1/)
    expect(screen.getAllByRole('button').filter((b) => b.tabIndex === 0)).toHaveLength(1)
  })

  it('takes translated labels', () => {
    render(
      <WeekGrid
        label="Timetable"
        days={days}
        periods={periods}
        value={[]}
        onChange={() => {}}
        labels={{ free: 'खाली', placed: (n) => `${n} राखियो` }}
      />,
    )
    expect(cell(/^Sun Period 1: खाली$/)).toBeTruthy()
    expect(screen.getByText('0 राखियो')).toBeTruthy()
  })
})

describe('LockedValue', () => {
  it('is a read-only value named by its label and described by its reason', () => {
    render(<LockedValue label="Academic year" value="2083 (current)" reason="Set when the classroom was created" />)
    const box = screen.getByRole('textbox', { name: 'Academic year' })
    expect(box.getAttribute('aria-readonly')).toBe('true')
    expect(box.textContent).toBe('2083 (current)')
    const described = document.getElementById(box.getAttribute('aria-describedby') as string)
    expect(described?.textContent).toBe('Set when the classroom was created')
    expect(screen.queryByText(/optional/)).toBeNull()
  })
})
