/**
 * The Week pane (FS-20): the bell down the left, the now line inside the
 * current period, timed tiles placed by their time, a teacher's own periods in
 * a 60px column, and the phone's strip of days.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { weekDays } from '@edforge/date-utils'
import type { LayeredEvent } from '../../../lib/calendar/source'
import type { BellPeriod } from '../../../lib/calendar/weekLayout'
import WeekPane, { type OwnPeriod, type WeekPaneProps } from '../WeekPane'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const period = (n: number, startTime: string, endTime: string, periodType = 'instructional'): BellPeriod => ({ periodId: `p${n}`, classPeriodName: `Period ${n}`, startTime, endTime, periodType, sortOrder: n })
const BELL = [period(1, '09:30', '10:15'), period(2, '10:15', '11:00'), period(3, '11:00', '11:45'), period(4, '11:45', '12:15', 'lunch'), period(5, '12:15', '13:00')]
const WEEK = weekDays('2026-12-16')
const TODAY = '2026-12-16'

const ev = (over: Partial<LayeredEvent> & Pick<LayeredEvent, 'id' | 'title' | 'start'>): LayeredEvent => ({ layer: 'events', role: 'event', ...over })

function pane(over: Partial<WeekPaneProps> = {}) {
  const props: WeekPaneProps = {
    week: WEEK,
    today: TODAY,
    selected: TODAY,
    daysOff: [6],
    events: [],
    bell: BELL,
    own: [],
    nowMinutes: 10 * 60 + 48,
    query: '',
    loading: false,
    phone: false,
    look: null,
    onSelectDay: vi.fn(),
    onSelectEvent: vi.fn(),
    onCloseLook: vi.fn(),
    ...over,
  }
  return { props, ...render(<WeekPane {...props} />) }
}

describe('Week on the bell (desktop and iPad)', () => {
  it('labels the left edge with each period and its 12-hour start, the break and before and after school', () => {
    pane()
    const edge = screen.getByRole('rowheader', { name: 'Periods' })
    expect(within(edge).getAllByText(/^Period \d$/).map((p) => p.textContent)).toEqual(['Period 1', 'Period 2', 'Period 3', 'Period 4'])
    expect(within(edge).getByText('9:30 AM')).toBeInTheDocument()
    expect(within(edge).getByText('12:15 PM')).toBeInTheDocument()
    expect(within(edge).getByText('Break')).toBeInTheDocument()
  })

  it('draws the red now line two-thirds of the way through Period 2, in today’s column only, with its time on the edge', () => {
    const { container } = pane()
    const lines = container.querySelectorAll('[data-now-line]')
    expect(lines).toHaveLength(1)
    // 44px before school + 60px Period 1 + 33/45 of Period 2.
    expect(parseFloat((lines[0] as HTMLElement).style.top)).toBeCloseTo(44 + 60 + 60 * (33 / 45), 5)
    expect(lines[0]!.closest('[role="gridcell"]')).toBe(container.querySelectorAll('[role="gridcell"]')[WEEK.indexOf(TODAY)])
    expect(container.querySelector('[data-now-label]')).toHaveTextContent('10:48 AM')
  })

  it('draws no now line when it is another week or outside school hours', () => {
    const { container, rerender, props } = pane({ nowMinutes: null })
    expect(container.querySelector('[data-now-line]')).toBeNull()
    rerender(<WeekPane {...props} nowMinutes={22 * 60} />)
    expect(container.querySelector('[data-now-line]')).toBeNull()
  })

  it('names today and gives the day off a narrow column with its AD date', () => {
    pane()
    expect(screen.getByRole('columnheader', { name: 'Wednesday 1 Poush' })).toHaveAttribute('aria-current', 'date')
    const saturday = screen.getByRole('columnheader', { name: 'Saturday 4 Poush' })
    expect(saturday).toHaveTextContent(/^Sat4/)
    expect(saturday).toHaveTextContent('19 Dec')
    expect(saturday.querySelector('small')).toHaveClass('basis-full')
    expect(screen.getByRole('grid', { name: 'Week' }).querySelector('[role="row"]')!.getAttribute('style')).toMatch(/3\.5rem,0\.42fr\);?$/)
  })

  it('puts a timed item at its time inside its period, with the time on it, and selects it', () => {
    const fair = ev({ id: 'fair', title: 'Fire drill', start: '2026-12-15', time: '10:15' })
    const { props } = pane({ events: [fair] })
    const tile = screen.getByRole('button', { name: /Fire drill, Tuesday 29 Mangsir, 10:15 AM, School event/ })
    expect(tile).toHaveTextContent('10:15 AM')
    // Period 2 starts at 44 + 60 = 104, plus 1px.
    expect(parseFloat(tile.style.top)).toBe(105)
    expect(parseFloat(tile.style.height)).toBe(58)
    fireEvent.click(tile)
    expect(props.onSelectEvent).toHaveBeenCalledWith(fair)
  })

  it('draws an all-day item once as a bar, and a leave over several days as one bar', () => {
    const leave = (day: string) => ev({ id: `leave:${day}`, layer: 'leave', role: 'leave', title: 'On leave: Sunita Rai', start: day })
    pane({ events: [leave('2026-12-16'), leave('2026-12-17'), ev({ id: 'fees', layer: 'fees', role: 'fee', title: 'Poush fees go out', start: '2026-12-16' })] })
    const lane = screen.getByRole('row', { name: 'All day' })
    expect(within(lane).getAllByRole('button', { name: /On leave: Sunita Rai/ })).toHaveLength(1)
    expect(within(lane).getByRole('button', { name: /Poush fees go out/ })).toBeInTheDocument()
  })

  it('marks the picked item tint-soft with its ring (C-3) and opens its quick look beside it', () => {
    const fair = ev({ id: 'fair', title: 'Science fair', start: '2026-12-17', time: '09:30' })
    pane({
      events: [fair],
      pickedId: 'fair',
      look: { layer: 'events', type: 'School event', title: 'Science fair', when: 'Thursday 2 Poush 2083' },
    })
    expect(screen.getByRole('button', { name: /Science fair/ })).toHaveClass('bg-[rgb(var(--tint-soft))]')
    const look = screen.getByRole('dialog', { name: 'Science fair' })
    expect(look.closest('[role="gridcell"]')).toBe(screen.getAllByRole('gridcell')[WEEK.indexOf('2026-12-17')])
  })

  it('holds exams in violet-soft and finds by words', () => {
    const exams = ev({ id: 'x', layer: 'terms', role: 'exam', title: 'Exams begin', start: '2026-12-18' })
    const { rerender, props } = pane({ events: [exams, ev({ id: 'b', title: 'Bus 3 leaves early', start: '2026-12-16', time: '14:30' })] })
    expect(screen.getByRole('button', { name: /Exams begin/ })).toHaveClass('bg-[rgb(var(--cal-exam-soft))]')
    rerender(<WeekPane {...props} events={[exams]} query="bus" />)
    expect(screen.queryByRole('button', { name: /Exams begin/ })).toBeNull()
  })

  it('shows a loading region, not the grid', () => {
    pane({ loading: true })
    expect(screen.queryByRole('grid')).toBeNull()
  })

  it('draws the approved grid for a school with no bell, by clock time and with no period names', () => {
    pane({ bell: [], events: [ev({ id: 'a', title: 'Fire drill', start: '2026-12-16', time: '10:00' })] })
    const edge = screen.getByRole('rowheader', { name: 'Periods' })
    expect(within(edge).queryByText(/Period/)).toBeNull()
    expect(within(edge).getByText('8:30 AM')).toBeInTheDocument()
    expect(within(edge).getByText('9:30 AM')).toBeInTheDocument()
    expect(within(edge).getByText('11:45 AM')).toBeInTheDocument()
    expect(within(edge).getByText('4:00 PM')).toBeInTheDocument()
    expect(within(edge).getByText('4:00 PM').parentElement).toHaveStyle({ height: '76px' })
    expect(screen.getByRole('button', { name: /Fire drill/ })).toBeInTheDocument()
    expect(document.querySelector('[data-now-line]')).not.toBeNull()
  })
})

describe('the teacher’s week (CL-4)', () => {
  const own = (id: string, date: string, startTime: string, endTime: string): OwnPeriod => ({ id, date, startTime, endTime, section: '10 A', room: '13', course: 'Maths' })

  it('draws own periods as quiet solid tiles with the class and the room, subject in the spoken label', () => {
    pane({ own: [own('a', '2026-12-16', '10:15', '11:00')] })
    const tile = document.querySelector('[data-own-period]') as HTMLElement
    expect(tile).toHaveTextContent('10 A')
    expect(tile).toHaveTextContent('Room 13')
    expect(tile).toHaveAccessibleName('Maths, 10 A, Wednesday, 10:15 AM – 11:00 AM, Room 13')
    expect(tile.tagName).toBe('SPAN')
    expect(tile.style.width).toBe('calc(100% - 6px)')
  })

  it('keeps a 60px column for the period when a school item sits beside it, and folds the next item into +N', () => {
    const own1 = own('a', '2026-12-16', '10:15', '11:00')
    const a = ev({ id: 'a', title: 'Morning briefing', start: '2026-12-16', time: '10:15' })
    const b = ev({ id: 'b', title: 'Staff meeting', start: '2026-12-16', time: '10:30' })
    const { props } = pane({ own: [own1], events: [a, b] })
    expect((document.querySelector('[data-own-period]') as HTMLElement).style.width).toBe('60px')
    expect(screen.getByRole('button', { name: /Morning briefing/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Staff meeting/ })).toBeNull()
    const more = screen.getByRole('button', { name: '1 more: Staff meeting' })
    expect(more).toHaveTextContent('+1')
    fireEvent.click(more)
    expect(props.onSelectEvent).toHaveBeenCalledWith(b)
  })

  it('shows the teacher’s class and room in Devanagari digits in Nepali', async () => {
    await i18n.changeLanguage('ne')
    pane({ own: [own('a', '2026-12-16', '10:15', '11:00')] })
    expect(document.querySelector('[data-own-period]')).toHaveTextContent('१०')
    expect(document.querySelector('[data-own-period]')).toHaveTextContent('कोठा १३')
  })
})

describe('Week on a phone', () => {
  it('is a strip of days with the picked day’s list under it, all-day first then by time', () => {
    const events = [
      ev({ id: 't', title: 'Bus 3 leaves early', start: '2026-12-16', time: '14:45' }),
      ev({ id: 'f', layer: 'fees', role: 'fee', title: 'Poush fees go out', start: '2026-12-16' }),
      ev({ id: 'o', title: 'Library week opens', start: '2026-12-15', time: '13:00' }),
    ]
    const { props } = pane({ phone: true, events })
    const strip = screen.getByRole('tablist', { name: 'This week' })
    expect(within(strip).getAllByRole('tab')).toHaveLength(7)
    expect(within(strip).getByRole('tab', { name: 'Wednesday 1 Poush, Today', selected: true })).toBeInTheDocument()
    const rows = within(screen.getByRole('tabpanel')).getAllByRole('button')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Fee due, All day, Poush fees go out', 'School event, 2:45 PM, Bus 3 leaves early'])
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Today')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('2 items')
    fireEvent.click(within(strip).getByRole('tab', { name: 'Tuesday 29 Mangsir' }))
    expect(props.onSelectDay).toHaveBeenCalledWith('2026-12-15')
  })

  it('opens the quick look as a sheet with the type line above the title', () => {
    pane({ phone: true, look: { layer: 'terms', type: 'Exam', title: 'Exams begin', when: 'Friday 3 Poush 2083' } })
    expect(screen.getByRole('dialog', { name: /Exams begin/ })).toBeInTheDocument()
  })
})
