import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createKindRegistry, type BellPeriod, type CalendarItem } from '../../engine'
import { BellWeek, type BellWeekProps } from '..'
import { fitTile } from '../useTileFit'

const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const days = NAMES.map((name, i) => ({
  date: `2027-02-${String(7 + i).padStart(2, '0')}`,
  short: name.slice(0, 3),
  number: String(7 + i),
  weekday: name,
  label: `${name}, February ${7 + i}`,
  off: i === 0 || i === 6,
}))
const bell: BellPeriod[] = [
  { id: 'p1', name: 'Period 1', start: 570, end: 615 },
  { id: 'p2', name: 'Period 2', start: 615, end: 660 },
  { id: 'lunch', name: 'Lunch', start: 660, end: 690, isBreak: true },
  { id: 'p3', name: 'Period 3', start: 690, end: 735 },
]
const formatTime = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`
const timed = (id: string, kind: string, date: string, startMinute: number, endMinute: number, more: Partial<CalendarItem> = {}): CalendarItem => ({ id, kind, title: id, start: date, startMinute, endMinute, ...more })
const week = (props: Partial<BellWeekProps> = {}) =>
  render(<BellWeek days={days} bell={bell} items={[]} kinds={createKindRegistry()} formatTime={formatTime} now={{ date: '2027-02-10', minute: 640 }} {...props} />)

describe('BellWeek', () => {
  it('names the days, marks today, and reads the timetable down its edge', () => {
    week()
    expect(screen.getByRole('columnheader', { name: 'Wednesday, February 10' })).toHaveAttribute('aria-current', 'date')
    expect(screen.getAllByRole('columnheader')).toHaveLength(7)
    for (const word of ['Before school', 'Period 1', '9:30 AM', 'Lunch', 'After school', '10:40 AM']) expect(screen.getByText(word)).toBeInTheDocument()
    expect(document.querySelectorAll('[data-now]')).toHaveLength(1)
  })

  it('draws no now line in another week, and nothing at all without a timetable', () => {
    const { rerender, container } = week({ now: { date: '2027-03-01', minute: 640 } })
    expect(document.querySelector('[data-now]')).toBeNull()
    rerender(<BellWeek days={days} bell={[]} items={[]} kinds={createKindRegistry()} formatTime={formatTime} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says an item whole, puts it in its day, and opens it', () => {
    const onSelect = vi.fn()
    week({
      onSelect,
      selected: 'Assembly',
      items: [timed('Assembly', 'school', '2027-02-08', 600, 645, { where: 'Auditorium', who: 'All 438 students', status: { word: '3 haven’t seen it', tone: 'warning' } })],
    })
    const monday = screen.getByRole('gridcell', { name: 'Monday, February 8' })
    const tile = within(monday).getByRole('button', { name: 'Assembly, 10:00 AM to 10:45 AM, Auditorium, All 438 students, 3 haven’t seen it' })
    expect(tile).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(tile)
    expect(onSelect).toHaveBeenCalledWith('Assembly')
  })

  it('rings the open item on every layer, a leave bar and an event included', () => {
    const items = [timed('Assembly', 'school', '2027-02-08', 600, 645), timed('Exam', 'exam', '2027-02-09', 600, 645), { id: 'Leave', kind: 'leave', title: 'Leave', start: '2027-02-10' }]
    for (const item of items) {
      const { unmount } = week({ items, selected: item.id, onSelect: vi.fn() })
      const [open, ...rest] = screen.getAllByRole('button').sort((a, b) => Number(b.getAttribute('aria-expanded') === 'true') - Number(a.getAttribute('aria-expanded') === 'true'))
      expect(open).toHaveAttribute('data-item', item.id)
      expect(open!.className).toMatch(/var\(--tint(-ink)?\)/)
      for (const other of rest) expect(other.className).not.toMatch(/shadow-\[[^ ]*var\(--tint/)
      unmount()
    }
  })

  it('lays a leave across its days with its status, and cuts a run at the week’s edge', () => {
    week({
      items: [
        { id: 'l1', kind: 'leave', title: 'Ryan Doyle, training', start: '2027-02-10', end: '2027-02-12', status: { word: 'Covered' } },
        { id: 'l2', kind: 'leave', title: 'Allison Porter, sick leave', short: 'Allison Porter, sick', start: '2027-02-10' },
        { id: 'x', kind: 'exam', title: 'Winter term exams', start: '2027-02-12', end: '2027-02-26' },
      ],
    })
    const run = screen.getByRole('button', { name: 'Ryan Doyle, training, Wednesday to Friday, all day, Covered' })
    expect(run.parentElement).toHaveStyle({ gridColumn: '5 / span 3' })
    expect(run).toHaveTextContent('Covered')
    expect(screen.getByRole('button', { name: 'Allison Porter, sick, Wednesday, all day' })).toHaveTextContent('Allison Porter, sick')
    expect(screen.getByRole('button', { name: /^Winter term exams/ }).parentElement).toHaveStyle({ gridColumn: '7 / span 2' })
  })

  it('names what "+N" stands for and leaves it inert', () => {
    week({ items: ['a', 'b', 'c', 'd'].map((id, i) => timed(id, 'school', '2027-02-10', 600 + i, 660)) })
    const more = screen.getByRole('img', { name: '2 more: c, d' })
    expect(more).toHaveTextContent('+2')
    expect(within(more.parentElement!).getAllByRole('button')).toHaveLength(2)
  })

  it('shows a person’s own periods, and opens one', () => {
    const onSelect = vi.fn()
    week({ onSelect, own: [{ id: 'own1', date: '2027-02-09', start: 570, end: 615, title: '9 B', where: 'Room 206', label: 'Math, Grade 9 B, Room 206' }] })
    fireEvent.click(screen.getByRole('button', { name: 'Math, Grade 9 B, Room 206' }))
    expect(onSelect).toHaveBeenCalledWith('own1')
  })

  it('moves between items with the arrows, over days that have none', () => {
    week({
      items: [timed('early', 'school', '2027-02-08', 570, 600), timed('late', 'school', '2027-02-08', 690, 735), timed('thursday', 'club', '2027-02-11', 690, 735)],
    })
    const at = (name: RegExp) => screen.getByRole('button', { name })
    at(/^early/).focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(at(/^late/)).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(at(/^thursday/)).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expect(at(/^thursday/)).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    expect(at(/^late/)).toHaveFocus()
  })
})

describe('fitTile', () => {
  afterEach(() => vi.restoreAllMocks())

  /** A tile whose words need the given numbers of 15px lines. */
  function tile(lines: { full: number; short: number; first: number; place: number; second: number }) {
    const el = document.createElement('button')
    el.innerHTML = '<span data-fit="title"><span data-fit="full"></span><span data-fit="short" hidden></span></span><span data-fit="line" id="one"><span data-fit="place"></span></span><span data-fit="line" id="two"></span>'
    const get = (q: string) => el.querySelector<HTMLElement>(q)!
    const title = get('[data-fit=title]')
    vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ lineHeight: '15px', paddingTop: '4px', paddingBottom: '4px' }) as CSSStyleDeclaration)
    const height = (node: HTMLElement, count: () => number) => Object.defineProperty(node, 'scrollHeight', { configurable: true, get: () => count() * 15 })
    height(title, () => (get('[data-fit=full]').hidden ? lines.short : lines.full))
    height(get('#one'), () => (get('[data-fit=place]').hidden ? lines.first : lines.place))
    height(get('#two'), () => lines.second)
    const drawn = () => [get('[data-fit=full]').hidden ? 'short' : 'full', !get('#one').hidden && (get('[data-fit=place]').hidden ? 'time' : 'time and place'), !get('#two').hidden && 'who'].filter(Boolean)
    return { el, title, drawn }
  }
  const words = { full: 2, short: 1, first: 1, place: 2, second: 1 }

  it('shows everything when there is room', () => {
    const t = tile(words)
    fitTile(t.el, 100)
    expect(t.drawn()).toEqual(['full', 'time and place', 'who'])
  })

  it('drops the place before the time, then every line that would be cut', () => {
    const t = tile(words)
    fitTile(t.el, 58)
    expect(t.drawn()).toEqual(['full', 'time'])
    fitTile(t.el, 40)
    expect(t.drawn()).toEqual(['full'])
  })

  it('takes the short title when the full one does not fit, and cuts only a title that still does not', () => {
    const t = tile(words)
    fitTile(t.el, 26)
    expect(t.drawn()).toEqual(['short'])
    expect(t.title.style.getPropertyValue('-webkit-line-clamp')).toBe('none')
    const long = tile({ ...words, short: 2 })
    fitTile(long.el, 26)
    expect(long.title.style.getPropertyValue('-webkit-line-clamp')).toBe('1')
  })

  it('starts over from the full words when the room grows', () => {
    const t = tile(words)
    fitTile(t.el, 26)
    fitTile(t.el, 100)
    expect(t.drawn()).toEqual(['full', 'time and place', 'who'])
  })
})
