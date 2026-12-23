import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createKindRegistry, schoolDay, type LessonMark } from '../../engine'
import { SchoolDayView, type SchoolDayViewProps } from '..'

const kinds = createKindRegistry()
const marks: LessonMark[] = [
  { type: 'notMarked', className: 'Grade 7 A', period: 'p1' },
  { type: 'covered', className: 'Grade 10 B', period: 'p2', subject: 'Science', who: 'Walter Lawson' },
]
const day = (found: LessonMark[]) =>
  schoolDay({
    date: '2027-02-10',
    bell: [
      { id: 'p1', name: 'Period 1', start: 570, end: 615 },
      { id: 'p2', name: 'Period 2', start: 615, end: 660 },
    ],
    classes: { p1: 26, p2: 26 },
    marks: found,
    items: [
      { id: 'briefing', kind: 'meeting', title: 'Morning briefing', where: 'Staff room', start: '2027-02-10', startMinute: 540 },
      { id: 'ryan', kind: 'leave', title: 'Ryan Doyle, at a science training', short: 'Ryan Doyle, training', start: '2027-02-10', status: { word: 'Covered' } },
    ],
    kinds,
    now: 648,
  })
const show = (props: Partial<SchoolDayViewProps> = {}) => render(<SchoolDayView label="Today on the bell" day={day(marks)} classes={26} kinds={kinds} now={648} formatTime={(minute) => `at ${minute}`} {...props} />)

describe('SchoolDayView', () => {
  it('marks the period that is on and the time in it', () => {
    show()
    const now = screen.getByText('26 of 26 classes have their teacher').closest('[aria-current]')!
    expect(now).toHaveAttribute('aria-current', 'time')
    expect(within(now as HTMLElement).getByText('at 648')).toBeInTheDocument()
  })

  it('opens an event, and one that lasts all day', () => {
    const onSelect = vi.fn()
    show({ onSelect })
    fireEvent.click(screen.getByRole('button', { name: 'Morning briefing, at 540, Staff room' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ryan Doyle, at a science training, Covered' }))
    expect(onSelect.mock.calls).toEqual([['briefing'], ['ryan']])
  })

  it('gives each need the page’s button, and opens every class', () => {
    const onShowAll = vi.fn()
    show({ onShowAll, actionFor: (need) => <button type="button">{need.classes.length === 1 ? 'Remind the teacher' : 'Remind the teachers'}</button> })
    const card = screen.getByRole('region', { name: /Needs someone/ })
    expect(within(card).getByText('1 thing')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Remind the teacher' })).toBeInTheDocument()
    expect(within(card).getByText('Grade 10 B Science is covered by Walter Lawson in Period 2')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: /See all 26 classes, period by period/ }))
    expect(onShowAll).toHaveBeenCalledOnce()
  })

  it('shows nothing about needs on a day when no one is needed, and keeps the way to every class', () => {
    show({ day: day([]), onShowAll: () => {} })
    expect(screen.queryByText('Needs someone')).not.toBeInTheDocument()
    expect(screen.queryByText('0 things')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See all 26 classes, period by period' })).toBeInTheDocument()
  })

  it('leaves out the second card when it would hold nothing', () => {
    const { container } = show({ day: day([]) })
    expect(container.querySelectorAll('section')).toHaveLength(1)
  })

  it('marks every class without a teacher the same, whatever its place in the list', () => {
    show({ day: day([{ type: 'noTeacher', className: 'Grade 6 A', period: 'p1' }, { type: 'noTeacher', className: 'Grade 8 B', period: 'p2' }, ...marks]) })
    const row = (title: string) => screen.getByText(title).parentElement!.parentElement!.className
    expect(row('Grade 6 A has no teacher')).toBe(row('Grade 8 B has no teacher'))
    expect(row('Grade 7 A not marked')).not.toBe(row('Grade 6 A has no teacher'))
  })
})
