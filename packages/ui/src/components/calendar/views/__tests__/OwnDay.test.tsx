import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createKindRegistry, type OwnDayRow } from '../../engine'
import { OwnDay, type OwnDayProps } from '..'

const rows: OwnDayRow[] = [
  { id: 'a', start: 615, under: 'Period 2', title: 'Math, Grade 10 A', detail: 'Room 208', note: 'Now · 17 of 18 in', now: true, leads: true },
  { id: 'b', start: 705, under: 'Lunch', title: 'Lunch', detail: '30 minutes', type: 'break' },
  { id: 'c', start: 840, under: 'Free', title: 'Free until 3:15 PM', type: 'free' },
]
const soon = { title: 'Coming up', note: 'This week', items: [{ id: 's', kind: 'exam', title: 'Winter term exams begin', when: '10:00 AM', under: 'Friday' }] }
const show = (props: Partial<OwnDayProps> = {}) => render(<OwnDay label="Wednesday, February 10" rows={rows} comingUp={soon} kinds={createKindRegistry()} formatTime={(minute) => `at ${minute}`} {...props} />)

describe('OwnDay', () => {
  it('opens a class, and marks the one that is on now', () => {
    const onSelect = vi.fn()
    show({ onSelect })
    const list = screen.getByRole('list', { name: 'Wednesday, February 10' })
    const now = within(list).getByRole('button', { name: /Math, Grade 10 A/ })
    expect(now).toHaveAttribute('aria-current', 'time')
    fireEvent.click(now)
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('a')
    expect(within(list).getAllByRole('button')).toHaveLength(1)
  })

  it('gives a free hour its own button', () => {
    show({ onSelect: () => {}, actionFor: (row) => row.type === 'free' && <button type="button">Book a meeting</button> })
    expect(within(screen.getAllByRole('listitem')[2]!).getByRole('button', { name: 'Book a meeting' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Book a meeting' })).toHaveLength(1)
  })

  it('lists what is coming, and nothing when there is nothing', () => {
    const onSelect = vi.fn()
    const { unmount } = show({ onSelect })
    fireEvent.click(within(screen.getByRole('region', { name: /Coming up/ })).getByRole('button', { name: /Winter term exams begin/ }))
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('s')
    unmount()
    show({ comingUp: { ...soon, items: [] } })
    expect(screen.queryByText('Coming up')).not.toBeInTheDocument()
  })
})
