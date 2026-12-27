import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axeViolations } from '../../../__tests__/axe'
import { Board, Hours, Lines, Seats, shortName, Stops, Strip, type DayClass } from '..'

const kids = [{ name: 'Ethan Carter' }, { name: 'Anna Mae Carter' }, { name: 'Liam Ortiz' }]
const classes: DayClass[] = [
  { name: '8 A', grade: '8', teacher: { name: 'Paige Young' }, line: '17 here' },
  { name: '8 B', grade: '8', teacher: { name: 'Claire Greene' }, line: '2 away', out: true, spoken: '2 away' },
  { name: '9 A', grade: '9', teacher: { name: 'Paul Rivera' }, mine: true },
]

describe('first-day parts', () => {
  it('writes a name as a seat does', () => {
    expect(shortName('Anna Mae Carter')).toBe('Anna C.')
    expect(shortName('Cher')).toBe('Cher')
  })

  it('seats are faces with short names; tapped seats press and say the full name', async () => {
    const onPress = vi.fn()
    const { container, rerender } = render(<Seats people={kids} label="Grade 8 B" device="desktop" />)
    expect(screen.getByRole('group', { name: 'Grade 8 B' })).toBeTruthy()
    expect(container.querySelectorAll('.ed-seats > div .ef-av')).toHaveLength(3)
    expect(screen.getByText('Ethan C.')).toBeTruthy()
    rerender(<Seats people={kids} label="Grade 8 B" tap pressed={new Set(['Liam Ortiz'])} onPress={onPress} device="phone" />)
    expect(container.querySelector('.ed-seats.phone')).not.toBeNull()
    const ethan = screen.getByRole('button', { name: 'Ethan Carter' })
    expect(ethan.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'Liam Ortiz' }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(ethan)
    expect(onPress).toHaveBeenCalledWith(kids[0])
  })

  it('hours are a titled list, quiet hours marked idle', async () => {
    const { container } = render(
      <Hours id="mon" title="Your Monday" sub="August 24" rows={[{ time: '8:30 AM', what: 'Homeroom', where: 'Room 12' }, { time: '12:10 PM', what: 'Lunch', idle: true }]} />,
    )
    expect(screen.getByRole('region', { name: 'Your Monday' })).toBeTruthy()
    expect(container.querySelectorAll('.ed-hours li')).toHaveLength(2)
    expect(container.querySelector('li.idle time')?.textContent).toBe('12:10 PM')
    expect(await axeViolations(container)).toEqual([])
  })

  it('lines draw a face only when the kind has one', () => {
    const rows = [{ person: kids[0], name: 'Ethan Carter', line: 'Grade 8 B', end: '8:20 AM' }]
    const { container, rerender } = render(<Lines rows={rows} />)
    expect(container.querySelector('.ed-lines li .ef-av')).not.toBeNull()
    expect(container.querySelector('.end')?.textContent).toBe('8:20 AM')
    rerender(<Lines rows={rows} kind="none" />)
    expect(container.querySelector('.ed-lines li .ef-av')).toBeNull()
  })

  it('stops are an ordered list with a dot each', () => {
    const { container } = render(<Stops stops={[{ time: '8:20 AM', name: 'Mill Creek', note: '9 get on' }, { time: '9:14 AM', name: 'School' }]} />)
    expect(container.querySelectorAll('ol.ed-stops > li')).toHaveLength(2)
    expect(container.querySelectorAll('.ed-stops i[aria-hidden="true"]')).toHaveLength(2)
  })

  it('the board groups homerooms by grade, inks the missing and rings the reader’s own', async () => {
    const { container } = render(<Board classes={classes} label="Classes" fill device="ipad" />)
    const cols = container.querySelectorAll('.ed-board.fill.ipad > [role="presentation"]')
    expect(cols).toHaveLength(2)
    expect(cols[0]!.querySelectorAll('[role="listitem"]')).toHaveLength(2)
    expect(container.querySelector('.out b')?.textContent).toBe('8 B')
    expect(container.querySelector('.mine b')?.textContent).toBe('9 A')
    expect((container.querySelectorAll('[role="listitem"]')[2] as HTMLElement).style.getPropertyValue('--i')).toBe('2')
    expect(screen.getAllByRole('listitem')[0]!.textContent).toContain('Paige Young')
    expect(await axeViolations(container)).toEqual([])
  })

  it('the strip writes each class without its space and says the teacher', () => {
    const { container } = render(<Strip classes={classes} label="Classes" device="phone" />)
    const items = screen.getAllByRole('listitem')
    expect(items[1]!.textContent).toBe('8B Claire Greene, 2 away')
    expect(container.querySelector('.ed-strip.phone .out')).toBe(items[1])
  })
})
