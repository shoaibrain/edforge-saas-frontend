import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { classWall, openPeriod, type ClassWallInput } from '../../engine'
import { ClassWallView, PhoneClassWall, type ClassWallViewProps } from '..'

const input = (more: Partial<ClassWallInput> = {}): ClassWallInput => ({
  bell: [
    { id: 'p1', name: 'Period 1', start: 570, end: 615 },
    { id: 'lunch', name: 'Lunch', start: 615, end: 645, isBreak: true },
    { id: 'p2', name: 'Period 2', start: 645, end: 690 },
  ],
  classes: [
    { id: '6a', name: 'Grade 6 A', label: '6 A', group: '6' },
    { id: '7a', name: 'Grade 7 A', label: '7 A', group: '7' },
  ],
  lessons: [
    { class: '6a', period: 'p1', subject: 'Science', teacher: 'Elena Ruiz', teacherShort: 'Elena' },
    { class: '7a', period: 'p1', subject: 'Math', teacher: 'Dale Orr', teacherShort: 'Dale', mark: 'notMarked' },
    { class: '6a', period: 'p2', subject: 'Art', teacher: 'Paige Lawson', mark: 'noTeacher', note: 'Paige Lawson isn’t in yet' },
    { class: '7a', period: 'p2', subject: 'Science', teacher: 'Elena Ruiz', teacherShort: 'Elena' },
  ],
  now: 660,
  ...more,
})
const props = (more: Partial<ClassWallViewProps> = {}, over: Partial<ClassWallInput> = {}): ClassWallViewProps => ({
  label: 'Today, every class in every period',
  wall: classWall(input(over)),
  onOpen: () => {},
  now: 660,
  formatTime: (minute) => `at ${minute}`,
  ...more,
})

describe('ClassWallView', () => {
  it('reads as a table: each class with what isn’t as planned', () => {
    render(<ClassWallView {...props()} />)
    const table = screen.getByRole('table', { name: 'Today, every class in every period' })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(4)
    const row = within(table).getByRole('row', { name: 'Grade 6 A: Period 2 no teacher yet' })
    expect(within(row).getAllByRole('cell')).toHaveLength(1)
    expect(within(row).getByRole('cell')).toHaveAttribute('aria-colindex', '4')
  })

  it('opens a period from its head, and closes the open one', () => {
    const onOpen = vi.fn()
    render(<ClassWallView {...props({ onOpen, open: openPeriod(input(), 'p2') })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Period 1, at 570 to at 615' }))
    const on = screen.getByRole('button', { name: 'Period 2, at 645 to at 690, now' })
    expect(on).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(on)
    expect(onOpen.mock.calls).toEqual([['p1'], [undefined]])
    expect(screen.queryByRole('button', { name: /Lunch/ })).not.toBeInTheDocument()
  })

  it('gives the lesson tapped, from the wall and from the open period', () => {
    const onSelect = vi.fn()
    render(<ClassWallView {...props({ onSelect, open: openPeriod(input(), 'p2') })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Period 2: no teacher yet' }))
    const under = screen.getByRole('region', { name: /^Period 2/ })
    fireEvent.click(within(under).getByRole('button', { name: /Grade 6 A.*Paige Lawson isn’t in yet.*No teacher yet/ }))
    fireEvent.click(within(under).getByRole('button', { name: /7 A.*Science · Elena/ }))
    expect(onSelect.mock.calls).toEqual([['6a|p2'], ['6a|p2'], ['7a|p2']])
  })

  it('says what Find found, and steps the rest back', () => {
    render(<ClassWallView {...props({}, { find: 'science' })} />)
    expect(screen.getByText('Science: 2 lessons today')).toBeInTheDocument()
    expect(screen.queryByText(/has no teacher/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Period 2: no teacher yet' })).toHaveClass('opacity-35')
    expect(screen.getByRole('button', { name: 'Period 2, Science with Elena Ruiz' })).not.toHaveClass('opacity-35')
  })

  it('holds the quick look only while its lesson is on the wall', () => {
    const look = <p>Quick look</p>
    const { rerender } = render(<ClassWallView {...props({ look, selected: '6a|p2' })} />)
    expect(screen.getByText('Quick look')).toBeInTheDocument()
    rerender(<ClassWallView {...props({ look, selected: '7a|p2' })} />)
    expect(screen.queryByText('Quick look')).not.toBeInTheDocument()
  })

  it.each([
    [16, undefined, false],
    [17, undefined, true],
    [17, 'math', true],
  ])('of %i classes, looking for %s, says it shows part: %s', (length, find, part) => {
    const classes = Array.from({ length }, (_, i) => ({ id: `c${i}`, name: `Grade ${i}`, label: `${i}`, group: `${i}` }))
    const long = input({ classes, find, lessons: classes.map((each) => ({ class: each.id, period: 'p2', subject: 'Math', teacher: 'Dale Orr' })) })
    render(<ClassWallView {...props({ wall: classWall(long), open: openPeriod(long, 'p2') })} />)
    const open = screen.getByRole('region', { name: /Period 2/ })
    expect(within(open).getAllByText('Math · Dale Orr')).toHaveLength(16)
    expect(screen.queryAllByText('Showing 16 of 17. Type a class, teacher or room above to narrow it.')).toHaveLength(part ? 1 : 0)
  })
})

describe('PhoneClassWall', () => {
  it('lists the periods, with the open one’s classes under its row', () => {
    const onOpen = vi.fn()
    render(<PhoneClassWall {...props({ onOpen, open: openPeriod(input(), 'p2') })} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(within(rows[0]!).getByText('1 not marked')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('30 minutes')).toBeInTheDocument()
    expect(within(rows[1]!).queryByRole('button')).not.toBeInTheDocument()
    expect(within(rows[2]!).getByRole('region', { name: 'Period 2' })).toBeInTheDocument()
    fireEvent.click(within(rows[0]!).getByRole('button'))
    expect(onOpen).toHaveBeenCalledWith('p1')
  })
})
