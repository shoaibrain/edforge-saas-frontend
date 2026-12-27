/**
 * Week, Day, Year, the keyboard and the §10 edge cases (#717 CK-03b, CK-03c,
 * CK-03d keyboard, §10.2, §10.3). Mangsir 2083 is the N1/N2 fixture (today
 * Tuesday 15 Mangsir, 1 Dec 2026); Ashadh 2083/2084 have 32 days, Poush 2084
 * has 29.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { weekDays } from '@edforge/date-utils'
import {
  CalendarToolbar,
  DayView,
  EventChip,
  KeyboardHelp,
  MonthView,
  PEEK_DELAY,
  WeekView,
  YearView,
  useCalendarKeyboard,
  type CalendarEvent,
  type CalendarKeyboardHandlers,
} from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const TODAY = '2026-12-01'
const WEEK = weekDays(TODAY)

const EVENTS: CalendarEvent[] = [
  { id: 'marks', title: 'Marks due · Unit test 3', role: 'exam', start: '2026-12-02' },
  { id: 'early', title: 'Classes end at 1:00', role: 'event', start: '2026-12-04' },
  { id: 'ptm', title: 'Parent–teacher meeting', role: 'event', start: '2026-12-04', time: '13:15' },
  { id: 'insp', title: 'Inspection visit', role: 'event', start: '2026-12-03', time: '11:00' },
  { id: 'ut', title: 'Unit test 3', role: 'exam', start: '2026-11-27', end: '2026-11-30' },
  { id: 'bibah', title: 'Bibah Panchami', role: 'closure', start: '2026-12-13' },
]

describe('WeekView (agenda style)', () => {
  it('draws the days, one all-day lane with bands, then each day with its status and timed items', () => {
    const onSelectDay = vi.fn()
    render(
      <WeekView
        days={WEEK}
        today={TODAY}
        events={EVENTS}
        statuses={{ '2026-11-29': 'School day', '2026-12-05': 'Day off' }}
        label="13 – 19 Mangsir 2083"
        onSelectDay={onSelectDay}
        onSelectEvent={vi.fn()}
      />,
    )
    const week = screen.getByRole('region', { name: '13 – 19 Mangsir 2083' })
    const lane = within(week).getByRole('group', { name: 'All day' })
    expect(within(lane).getByRole('button', { name: /Exam · Unit test 3/ })).toHaveAttribute('data-variant', 'band')
    expect(within(lane).getByRole('button', { name: /Marks due · Unit test 3/ })).toBeInTheDocument()
    expect(within(lane).getByRole('button', { name: /Classes end at 1:00/ })).toBeInTheDocument()
    expect(within(lane).queryByRole('button', { name: /Parent–teacher meeting/ })).toBeNull()

    const header = week.querySelector('button[data-day="2026-12-01"]') as HTMLElement
    expect(header).toHaveAttribute('aria-current', 'date')
    expect(header).toHaveTextContent('15')
    expect(header).toHaveTextContent('Dec 1')
    expect(week.querySelector('button[data-day="2026-12-05"]')).toHaveTextContent('Sat · Day off')

    const friday = within(week).getByRole('listitem', { name: 'Friday 18 Mangsir 2083' })
    expect(within(friday).getByRole('button', { name: /1:15 · Parent–teacher meeting/ })).toHaveAttribute('data-variant', 'dot')
    expect(within(friday).queryByText('Classes end at 1:00')).toBeNull()
    expect(within(week).getByRole('listitem', { name: 'Sunday 13 Mangsir 2083' })).toHaveTextContent('School day')

    fireEvent.click(header)
    expect(onSelectDay).toHaveBeenCalledWith('2026-12-01')
  })

  it('compact (768–1023, N12): no lane; each day lists its all-day items, then timed, and a closure band replaces the status', () => {
    const days = weekDays('2026-12-13')
    render(<WeekView days={days} today={TODAY} events={EVENTS} statuses={{ '2026-12-13': 'Closed: Bibah Panchami' }} compact onSelectEvent={vi.fn()} />)
    expect(screen.queryByRole('group', { name: 'All day' })).toBeNull()
    const sunday = screen.getByRole('listitem', { name: 'Sunday 27 Mangsir 2083' })
    expect(within(sunday).getByRole('button', { name: /Bibah Panchami · closed/ })).toBeInTheDocument()
    expect(within(sunday).queryByText('Closed: Bibah Panchami')).toBeNull()
    expect(screen.getByRole('listitem', { name: 'Monday 28 Mangsir 2083' })).toHaveTextContent('Nothing on this day')
  })

  it('crosses the BS year: the week of 1 Baishakh 2084 shows Chaitra and Baishakh days', () => {
    render(<WeekView days={weekDays('2027-04-15')} events={[]} compact />)
    const rows = screen.getAllByRole('listitem').map((r) => r.getAttribute('aria-label'))
    expect(rows.some((r) => /Chaitra 2083$/.test(r!))).toBe(true)
    expect(rows).toContain('Wednesday 1 Baishakh 2084')
  })
})

describe('DayView', () => {
  it('shows the day, its status line, the all-day items, then timed ones in clock order', () => {
    render(<DayView day="2026-12-04" today={TODAY} events={EVENTS} status="School day 172 of 274" onSelectEvent={vi.fn()} />)
    const day = screen.getByRole('region', { name: 'Friday 18 Mangsir 2083' })
    expect(within(day).getByText('Dec 4, 2026')).toBeInTheDocument()
    expect(within(day).getByText('School day 172 of 274')).toBeInTheDocument()
    expect(within(within(day).getByRole('group', { name: 'All day' })).getByRole('button', { name: /Classes end at 1:00/ })).toBeInTheDocument()
    expect(within(day).getByRole('button', { name: /1:15 · Parent–teacher meeting/ })).toBeInTheDocument()
  })

  it('says when a day has nothing, and names a closure', () => {
    const { rerender } = render(<DayView day="2026-12-06" events={EVENTS} />)
    expect(screen.getByText('Nothing on this day')).toBeInTheDocument()
    rerender(<DayView day="2026-12-06" events={EVENTS} emptyLine={false} />)
    expect(screen.queryByText('Nothing on this day')).not.toBeInTheDocument()
    rerender(<DayView day="2026-12-13" events={EVENTS} status="Closed: Bibah Panchami" onSelectEvent={vi.fn()} />)
    expect(screen.getByText('Closed: Bibah Panchami')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Bibah Panchami · closed/ })).toBeInTheDocument()
  })
})

describe('YearView', () => {
  it('draws twelve months with length and starting weekday, bolding 32 and 29 (§10.2, N11)', () => {
    render(<YearView year={2084} />)
    const ashadh = screen.getByRole('region', { name: 'Ashadh 2084' })
    const length = within(ashadh).getByText(/^32 days · starts \w{3}$/)
    expect(length).toHaveClass('font-bold')
    const poush = screen.getByRole('region', { name: 'Poush 2084' })
    expect(within(poush).getByText('29 days · starts Thu')).toHaveClass('font-bold')
    expect(poush.querySelectorAll('[data-day]')).toHaveLength(29)
    const baishakh = screen.getByRole('region', { name: 'Baishakh 2084' })
    expect(within(baishakh).getByText(/^31 days · starts/)).not.toHaveClass('font-bold')
    expect(screen.getAllByRole('region')).toHaveLength(12)
  })

  it('shows Ashadh 2083 with 32 days, term labels, school days, closed and exam days, today, and opens a month (N3)', () => {
    const onSelectMonth = vi.fn()
    render(
      <YearView
        year={2083}
        today={TODAY}
        marks={{ '2026-12-13': { closed: true }, '2026-11-17': { exam: true } }}
        months={{ 8: { term: 'Term 3', currentTerm: true, schoolDays: 25 } }}
        summary={<p>274 school days</p>}
        onSelectMonth={onSelectMonth}
      />,
    )
    expect(within(screen.getByRole('region', { name: 'Ashadh 2083' })).getByText(/^32 days/)).toHaveClass('font-bold')
    const mangsir = screen.getByRole('region', { name: 'Mangsir 2083' })
    expect(within(mangsir).getByText('Term 3')).toBeInTheDocument()
    expect(within(mangsir).getByText('25 school days')).toBeInTheDocument()
    expect(within(mangsir).getByText('Nov–Dec')).toBeInTheDocument()
    expect(mangsir.querySelector('[data-day="2026-12-13"]')).toHaveAttribute('data-closed')
    expect(mangsir.querySelector('[data-day="2026-11-17"]')).toHaveAttribute('data-exam')
    expect(within(mangsir).getByText('1 day closed, 1 exam day')).toHaveClass('sr-only')
    expect(screen.getByText('274 school days')).toBeInTheDocument()
    fireEvent.click(within(mangsir).getByRole('button', { name: 'Mangsir 2083' }))
    expect(onSelectMonth).toHaveBeenCalledWith(8)
  })

  it('speaks Nepali: Devanagari digits and month names', async () => {
    await i18n.changeLanguage('ne')
    render(<YearView year={2084} />)
    const poush = screen.getByRole('region', { name: 'पुष २०८४' })
    expect(within(poush).getByText(/^२९ दिन · /)).toHaveClass('font-bold')
  })
})

describe('§10.2 in Month and the toolbar', () => {
  it('labels the next month’s first day with its name: Poush 2084 trails into "1 Magh" (N10)', () => {
    render(<MonthView year={2084} month={9} events={[]} />)
    const cells = screen.getAllByRole('gridcell')
    // 29 Poush 2084 is Thursday 13 Jan 2028: the last row trails 1 and 2 Magh.
    expect(cells[cells.length - 2]).toHaveTextContent('1Magh')
    expect(cells[cells.length - 1].querySelector('[data-bs]')).toHaveAttribute('data-bs', '2084-10-2')
    const inMonth = cells.filter((c) => (c.querySelector('[data-bs]') as HTMLElement).dataset.bs!.startsWith('2084-9-'))
    expect(inMonth).toHaveLength(29)
    expect(cells.length % 7).toBe(0)
  })

  it('crosses Chaitra 2083 into Baishakh 2084 with the dimmed "1 Baishakh"', () => {
    render(<MonthView year={2083} month={12} events={[]} />)
    const next = screen.getAllByRole('gridcell').find((c) => c.querySelector('[data-bs="2084-1-1"]'))
    expect(next).toHaveTextContent('1Baishakh')
  })

  it('states the AD span and the length when a month is not 30 or 31 days', () => {
    const props = { onToday: () => {}, onPrevious: () => {}, onNext: () => {}, view: 'month' as const, onViewChange: () => {} }
    const { rerender } = render(<CalendarToolbar {...props} month={{ year: 2084, month: 9 }} />)
    expect(screen.getByText('Dec 16, 2027 – Jan 13, 2028 · 29 days')).toBeInTheDocument()
    rerender(<CalendarToolbar {...props} month={{ year: 2083, month: 3 }} />)
    expect(screen.getByText(/^Jun 15 – Jul 16, 2026 · 32 days$/)).toBeInTheDocument()
    rerender(<CalendarToolbar {...props} month={{ year: 2084, month: 3 }} />)
    expect(screen.getByText(/ · 32 days$/)).toBeInTheDocument()
    rerender(<CalendarToolbar {...props} month={{ year: 2083, month: 8 }} term="Term 3" />)
    expect(screen.getByText('Nov 17 – Dec 15, 2026 · 29 days · Term 3')).toBeInTheDocument()
  })
})

describe('§10.3 provisional', () => {
  it('marks a provisional item with an outline, a hatch and the word, never colour alone', () => {
    render(<EventChip event={{ id: 'tamu', title: 'Tamu Lhosar', role: 'closure', start: '2027-12-30', provisional: true }} onSelect={() => {}} />)
    const chip = screen.getByRole('button', { name: 'Closed · Tamu Lhosar · Provisional' })
    expect(chip).toHaveAttribute('data-provisional')
    expect(chip.className).toMatch(/outline/)
    expect(chip.className).toMatch(/repeating-linear-gradient/)
    expect(chip.className).not.toMatch(/amber|warning/)
    expect(chip).toHaveTextContent('Provisional')
  })

  it('outlines and labels a provisional closed day in Month (N10)', () => {
    render(<MonthView year={2084} month={9} events={[{ id: 'tamu', title: 'Tamu Lhosar', role: 'closure', start: '2027-12-30', provisional: true }]} />)
    const cell = document.querySelector('[data-day="2027-12-30"]') as HTMLElement
    expect(cell).toHaveAttribute('data-provisional')
    expect(within(cell).getByText('Provisional')).toBeInTheDocument()
    expect(within(cell).getByRole('button')).toHaveAccessibleName(/Tamu Lhosar · closed, Provisional/)
  })
})

function Keys(props: Partial<CalendarKeyboardHandlers> & { handlers: CalendarKeyboardHandlers }) {
  useCalendarKeyboard(props.handlers)
  return (
    <div>
      <input aria-label="Search events" type="search" />
      <textarea aria-label="Notes" />
      <button type="button">Plain button</button>
    </div>
  )
}

function handlers(): CalendarKeyboardHandlers & Record<string, ReturnType<typeof vi.fn>> {
  return {
    onToday: vi.fn(),
    onView: vi.fn(),
    onNext: vi.fn(),
    onPrevious: vi.fn(),
    onSearch: vi.fn(),
    onHelp: vi.fn(),
    onEscape: vi.fn(),
    onPeek: vi.fn(),
  } as never
}

describe('useCalendarKeyboard', () => {
  it('binds t, d w m y a, j k, /, ? and Esc', () => {
    const h = handlers()
    render(<Keys handlers={h} />)
    const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.body, { key, ...init })
    press('t')
    expect(h.onToday).toHaveBeenCalledTimes(1)
    for (const [key, view] of [
      ['d', 'day'],
      ['w', 'week'],
      ['m', 'month'],
      ['y', 'year'],
      ['a', 'schedule'],
    ]) {
      press(key)
      expect(h.onView).toHaveBeenLastCalledWith(view)
    }
    press('j')
    expect(h.onNext).toHaveBeenCalledTimes(1)
    press('k')
    expect(h.onPrevious).toHaveBeenCalledTimes(1)
    press('/')
    expect(h.onSearch).toHaveBeenCalledTimes(1)
    press('?', { shiftKey: true })
    expect(h.onHelp).toHaveBeenCalledTimes(1)
    press('Escape')
    expect(h.onEscape).toHaveBeenCalledTimes(1)
  })

  it('leaves c, e, Delete and ⇧M unbound, ignores ⌘/Ctrl combinations, and is off while typing', () => {
    const h = handlers()
    render(<Keys handlers={h} />)
    for (const key of ['c', 'e', 'Delete']) fireEvent.keyDown(document.body, { key })
    fireEvent.keyDown(document.body, { key: 'M', shiftKey: true })
    fireEvent.keyDown(document.body, { key: 't', metaKey: true })
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })
    for (const fn of Object.values(h)) expect(fn).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'm' })
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Notes' }), { key: 't' })
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: '?' })
    expect(h.onView).not.toHaveBeenCalled()
    expect(h.onToday).not.toHaveBeenCalled()
    expect(h.onHelp).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByRole('button', { name: 'Plain button' }), { key: 'w' })
    expect(h.onView).toHaveBeenCalledWith('week')
  })

  it('peeks at the panel while ⌘ is held, not on a quick ⌘ shortcut', () => {
    vi.useFakeTimers()
    const h = handlers()
    render(<Keys handlers={h} />)
    fireEvent.keyDown(document.body, { key: 'Meta', metaKey: true })
    fireEvent.keyDown(document.body, { key: 'c', metaKey: true })
    vi.advanceTimersByTime(PEEK_DELAY + 50)
    expect(h.onPeek).not.toHaveBeenCalled()
    fireEvent.keyUp(document.body, { key: 'Meta' })

    fireEvent.keyDown(document.body, { key: 'Meta', metaKey: true })
    vi.advanceTimersByTime(PEEK_DELAY + 10)
    expect(h.onPeek).toHaveBeenLastCalledWith(true)
    fireEvent.keyUp(document.body, { key: 'Meta' })
    expect(h.onPeek).toHaveBeenLastCalledWith(false)
  })
})

describe('KeyboardHelp (N12)', () => {
  it('lists the bound shortcuts, takes focus when opened with ?, and closes', () => {
    const onClose = vi.fn()
    render(
      <>
        <button type="button">Before</button>
        <KeyboardHelp open onClose={onClose} />
      </>,
    )
    const panel = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(panel).toHaveFocus()
    const terms = within(panel).getAllByRole('term').map((t) => t.textContent)
    expect(terms).toEqual(['Today', 'Day · Week · Month', 'Year · Schedule', 'Next · previous', 'Search', 'Shortcuts', 'Close'])
    expect(within(panel).queryByText(/New event|Delete|Move to/)).toBeNull()
    expect(panel).toHaveTextContent('Hold ⌘ to see this. Letter keys do nothing while you type in a field.')
    fireEvent.click(within(panel).getByRole('button', { name: 'Close shortcuts' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('peeks without taking focus or a close button', () => {
    render(
      <>
        <button type="button">Before</button>
        <KeyboardHelp open peek onClose={() => {}} />
      </>,
    )
    screen.getByRole('button', { name: 'Before' }).focus()
    const panel = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(panel).not.toHaveFocus()
    expect(within(panel).queryByRole('button')).toBeNull()
  })
})
