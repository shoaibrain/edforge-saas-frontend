import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SchedulePreview } from '../SchedulePreview'

const days = [
  { date: '2084-01-10', label: 'Sun 10' },
  { date: '2084-01-11', label: 'Mon 11', note: 'Holiday' },
  { date: '2084-01-12', label: 'Tue 12' },
]
const items = [
  { id: 'b', date: '2084-01-10', start: '13:00', end: '15:00', title: 'Science' },
  { id: 'a', date: '2084-01-10', start: '10:00', end: '12:00', title: 'Maths', warning: 'Overlaps another paper' },
]

describe('SchedulePreview', () => {
  it('draws a card per day with items or a note, items in clock order', () => {
    render(<SchedulePreview label="Timetable" days={days} items={items} />)
    const list = screen.getByRole('list', { name: 'Timetable' })
    expect(within(list).getByText('Mon 11')).toBeInTheDocument()
    expect(within(list).queryByText('Tue 12')).not.toBeInTheDocument()
    const titles = within(list).getAllByText(/Maths|Science/).map((n) => n.textContent)
    expect(titles).toEqual(['Maths', 'Science'])
    expect(screen.getByText('Overlaps another paper')).toBeInTheDocument()
  })

  it('shows empty days when asked', () => {
    render(<SchedulePreview label="Timetable" days={days} items={items} showEmptyDays emptyLabel="No paper" />)
    expect(screen.getByText('Tue 12')).toBeInTheDocument()
    expect(screen.getAllByText('No paper').length).toBe(2)
  })

  it('makes items buttons when onSelect is given', async () => {
    const onSelect = vi.fn()
    render(<SchedulePreview label="Timetable" days={days} items={items} onSelect={onSelect} />)
    await userEvent.click(screen.getByRole('button', { name: /Maths/ }))
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })
})
