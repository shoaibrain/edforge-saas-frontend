/**
 * Calendar kit (#717 CAL-0): Mangsir 2083 (today Tuesday 15 Mangsir, 1 Dec
 * 2026) and the 6 A week the design boards share, in English and Nepali.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { nowPeriod, periodDay, type TimetablePeriod, type TimetableSection } from '@edforge/date-utils'
import { AgendaList, CalendarMonth, CalendarWeekGrid, DayPills, PeriodList, RoutineMatrix } from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const TODAY = '2026-12-01'

describe('CalendarMonth', () => {
  const marks = {
    '2026-11-17': { exam: true },
    '2026-12-04': { event: true },
    '2026-12-09': { staff: true },
    '2026-12-13': { closed: true },
  }

  it('draws Mangsir 2083 Sun–Sat with BS days large, AD days small, today and marks', () => {
    render(<CalendarMonth year={2083} month={8} today={TODAY} selected="2026-12-04" marks={marks} />)
    const grid = screen.getByRole('grid', { name: 'Mangsir 2083' })
    const headers = within(grid).getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(within(grid).getAllByRole('row')).toHaveLength(6)

    const today = within(grid).getByRole('button', { name: /Tuesday, 15 Mangsir 2083 · Dec 1/ })
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(today.querySelector<HTMLElement>('[data-bs-day]')!.className).toContain('bg-[rgb(var(--cal-today))]')

    const selected = within(grid).getByRole('button', { name: /Friday, 18 Mangsir 2083 · Dec 4, Event/ })
    expect(selected.closest('[role="gridcell"]')).toHaveAttribute('aria-selected', 'true')
    expect(selected.className).toContain('border-[rgb(var(--cal-selected-ring))]')
    expect(selected.querySelector('[data-mark="event"]')).not.toBeNull()

    const closed = within(grid).getByRole('button', { name: /27 Mangsir 2083 · Dec 13, Closed/ })
    expect(closed.className).toContain('bg-[rgb(var(--cal-closed-fill))]')
    expect(within(grid).getByRole('button', { name: /Wednesday, 23 Mangsir 2083 · Dec 9, Staff day/ })).toBeInTheDocument()
    expect(grid.querySelector('[data-day="2026-11-17"]')!.parentElement!.querySelector('[data-mark="exam"]')).not.toBeNull()

    const saturday = within(grid).getByRole('button', { name: /Saturday, 5 Mangsir 2083/ })
    expect(saturday.querySelector<HTMLElement>('[data-bs-day]')!.className).toContain('text-[rgb(var(--cal-day-off-text))]')
    expect(saturday.className).not.toContain('bg-')

    const outside = grid.querySelector<HTMLButtonElement>('[data-day="2026-11-15"]')!
    expect(outside).toBeDisabled()
    expect(screen.getByText('School closed')).toBeInTheDocument()
  })

  it('moves focus with arrows, Home and End, and changes month with PageDown and past the edge', () => {
    const onMonthChange = vi.fn()
    const onSelect = vi.fn()
    render(<CalendarMonth year={2083} month={8} today={TODAY} onMonthChange={onMonthChange} onSelect={onSelect} />)
    const grid = screen.getByRole('grid')
    const focusable = grid.querySelectorAll('button[tabindex="0"]')
    expect(focusable).toHaveLength(1)
    const start = focusable[0] as HTMLElement
    expect(start.dataset.day).toBe(TODAY)
    start.focus()

    fireEvent.keyDown(start, { key: 'ArrowRight' })
    expect(document.activeElement).toHaveAttribute('data-day', '2026-12-02')
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement).toHaveAttribute('data-day', '2026-12-09')
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    expect(document.activeElement).toHaveAttribute('data-day', '2026-12-06')
    fireEvent.keyDown(document.activeElement!, { key: 'End' })
    expect(document.activeElement).toHaveAttribute('data-day', '2026-12-12')
    fireEvent.click(document.activeElement!)
    expect(onSelect).toHaveBeenCalledWith('2026-12-12', expect.objectContaining({ bs: { year: 2083, month: 8, day: 26 } }))

    fireEvent.keyDown(document.activeElement!, { key: 'PageDown' })
    expect(onMonthChange).toHaveBeenLastCalledWith({ year: 2083, month: 9 })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(onMonthChange).toHaveBeenLastCalledWith({ year: 2083, month: 9 })
  })

  it('stays inside the month without onMonthChange', () => {
    render(<CalendarMonth year={2083} month={8} today="2026-12-15" />)
    const last = screen.getByRole('grid').querySelector<HTMLElement>('button[tabindex="0"]')!
    last.focus()
    fireEvent.keyDown(last, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(last)
  })

  it('shows the term band on the track and a compact size without AD days or legend', () => {
    const { container } = render(
      <CalendarMonth year={2083} month={8} size="compact" termBand={{ label: 'Term 3', detail: '61 school days left', progress: 0.125, segments: 4 }} />,
    )
    const fills = container.querySelectorAll<HTMLElement>('[data-term-fill]')
    expect(fills).toHaveLength(4)
    expect(fills[0].style.width).toBe('50%')
    expect(fills[0].className).toContain('bg-[rgb(var(--cal-term-band))]')
    expect(fills[1].style.width).toBe('0%')
    expect(screen.queryByText('Nov 17')).toBeNull()
    expect(screen.queryByText('School closed')).toBeNull()
  })

  it('speaks Nepali: Devanagari digits, short weekdays without बार, common month names', async () => {
    await i18n.changeLanguage('ne')
    render(<CalendarMonth year={2083} month={8} today={TODAY} />)
    const grid = screen.getByRole('grid', { name: 'मंसिर २०८३' })
    expect(within(grid).getAllByRole('columnheader')[0]).toHaveTextContent('आइत')
    expect(screen.getAllByText('नोभे १७').length).toBeGreaterThan(0)
    expect(within(grid).getByRole('button', { name: /मंगलबार, १५ मंसिर २०८३ · डिसे १/ })).toHaveAttribute('aria-current', 'date')
  })
})

const P = (periodId: string, start: string, end: string, periodSet: string, periodType = 'instructional'): TimetablePeriod => ({
  periodId, classPeriodName: periodType === 'instructional' ? periodId : periodType === 'recess' ? 'Recess' : 'Lunch', startTime: start, endTime: end, periodSet, periodType,
})
const PERIODS = [
  P('u1', '10:00', '10:45', 'Upper'),
  P('u2', '10:45', '11:30', 'Upper'),
  P('ur', '11:30', '11:45', 'Upper', 'recess'),
  P('u3', '11:45', '12:30', 'Upper'),
  P('f1', '10:00', '10:40', 'Fri'),
]
const SECTIONS: TimetableSection[] = [
  { id: 'eng', subject: 'English', teacher: 'Sushila Rai', room: 'Room 12', meetings: [{ dayOfWeek: 2, classPeriodId: 'u1' }, { dayOfWeek: 5, classPeriodId: 'f1' }] },
  { id: 'mat', subject: 'Maths', teacher: 'Ramesh Adhikari', room: 'Room 12', meetings: [{ dayOfWeek: 2, classPeriodId: 'u2' }] },
  { id: 'sci', subject: 'Science', teacher: 'Bimala Karki', room: 'Lab 2', meetings: [{ dayOfWeek: 2, classPeriodId: 'u3' }] },
]
const TUESDAY = periodDay(SECTIONS, PERIODS, 2)
const FRIDAY = periodDay(SECTIONS, PERIODS, 5)

describe('DayPills', () => {
  const week = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].map((date, weekday) => ({
    weekday,
    date,
    off: weekday === 6,
  }))

  it('is a radiogroup with Saturday off and arrows that skip it', () => {
    const onChange = vi.fn()
    render(<DayPills days={week} value={5} today={2} onChange={onChange} label="Day" />)
    const group = screen.getByRole('radiogroup', { name: 'Day' })
    const radios = within(group).getAllByRole('radio')
    expect(radios).toHaveLength(7)
    expect(radios[5]).toHaveAttribute('aria-checked', 'true')
    expect(radios[2]).toHaveAccessibleName('Tuesday 15')
    expect(radios[6]).toHaveAttribute('aria-disabled', 'true')
    expect(radios[6]).toHaveAccessibleName('Saturday 19 Off')
    fireEvent.keyDown(radios[5], { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith(0)
    fireEvent.click(radios[6])
    expect(onChange).toHaveBeenCalledTimes(1)
    fireEvent.click(radios[3])
    expect(onChange).toHaveBeenLastCalledWith(3)
  })
})

describe('PeriodList', () => {
  it('shows periods with times, breaks with their length, and Now as a ring with minutes left', () => {
    const onRowPress = vi.fn()
    const { container } = render(<PeriodList rows={TUESDAY} now={nowPeriod(TUESDAY, '12:05')} onRowPress={onRowPress} label="Tuesday" />)
    const list = screen.getByRole('list', { name: 'Tuesday' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByText('Recess · 15 min')).toBeInTheDocument()
    expect(screen.getByText('Sushila Rai · Room 12')).toBeInTheDocument()
    expect(screen.getByText('25 min left')).toBeInTheDocument()
    expect(container.querySelectorAll('[data-now-ring]')).toHaveLength(1)
    expect(container.querySelector('[aria-current="time"]')).toHaveTextContent('Science')
    fireEvent.click(screen.getByRole('button', { name: /Period 1/ }))
    expect(onRowPress).toHaveBeenCalledWith(expect.objectContaining({ periodId: 'u1', number: 1 }))
  })

  it('names breaks in Nepali and uses Devanagari digits', async () => {
    await i18n.changeLanguage('ne')
    render(<PeriodList rows={TUESDAY} now={nowPeriod(TUESDAY, '12:05')} />)
    expect(screen.getByText('टिफिन · १५ मिनेट')).toBeInTheDocument()
    expect(screen.getByText('२५ मिनेट बाँकी')).toBeInTheDocument()
    expect(screen.getByText('बिहान १०:००')).toBeInTheDocument()
  })

  it('shows a break by the name the school saved ("Tiffin"), in every language', async () => {
    const tiffin = periodDay(SECTIONS, PERIODS.map((p) => (p.periodType === 'recess' ? { ...p, classPeriodName: 'Tiffin' } : p)), 2)
    const { unmount } = render(<PeriodList rows={tiffin} />)
    expect(screen.getByText('Tiffin · 15 min')).toBeInTheDocument()
    unmount()
    await i18n.changeLanguage('ne')
    render(<PeriodList rows={tiffin} />)
    expect(screen.getByText('Tiffin · १५ मिनेट')).toBeInTheDocument()
  })
})

describe('CalendarWeekGrid', () => {
  const days = [
    { weekday: 2, date: '2026-12-01', rows: TUESDAY },
    { weekday: 5, date: '2026-12-04', rows: FRIDAY },
  ]

  it('aligns days by period, hatches missing periods and inverts the Now cell with a bar', () => {
    const { container } = render(
      <CalendarWeekGrid days={days} today={2} now={{ weekday: 2, periodId: 'u3', elapsed: 0.5, minutesLeft: 25 }} label="6 A this week" />,
    )
    const table = screen.getByRole('table', { name: '6 A this week' })
    expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Period 1 10:00', 'Period 2 10:45', 'Recess', 'Period 3 11:45'])
    expect(container.querySelectorAll('[data-no-period]')).toHaveLength(2)
    const now = screen.getByLabelText('Tuesday, Period 3, Science, Now, 25 min left')
    expect(now.className).toContain('bg-[rgb(var(--cal-now))]')
    expect(container.querySelector<HTMLElement>('[data-now-bar]')!.style.width).toBe('50%')
  })

  it('becomes a grid of buttons with onCellPress', () => {
    const onCellPress = vi.fn()
    render(<CalendarWeekGrid days={days} onCellPress={onCellPress} selected={{ weekday: 5, periodId: 'f1' }} label="Week" />)
    expect(screen.getByRole('grid', { name: 'Week' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Friday, Period 1, English' }))
    expect(onCellPress).toHaveBeenCalledWith(5, expect.objectContaining({ periodId: 'f1' }))
  })
})

describe('AgendaList', () => {
  it('groups by this week, later this month and later months, with tags by role', () => {
    const onPress = vi.fn()
    render(
      <AgendaList
        today={TODAY}
        label="Agenda"
        items={[
          { id: 'ptm', start: '2026-12-04', title: 'Parent–teacher meeting', kind: 'event', onPress },
          { id: 'today', start: TODAY, title: 'Today' },
          { id: 'staff', start: '2026-12-09', title: 'Staff training', kind: 'staff' },
          { id: 'sports', start: '2026-12-22', end: '2026-12-25', title: 'Sports week', kind: 'event' },
          { id: 'ny', start: '2027-01-01', title: 'New Year (AD)', kind: 'closed' },
        ]}
      />,
    )
    const headings = screen.getAllByRole('heading').map((h) => h.textContent)
    expect(headings).toEqual(['This week · 13 to 19 Mangsir', 'Later in Mangsir', 'Poush 2083'])
    const poush = screen.getByRole('region', { name: 'Poush 2083' })
    expect(within(poush).getByText('7–10')).toBeInTheDocument()
    expect(within(poush).getByText('Tue–Fri')).toBeInTheDocument()
    expect(within(poush).getByText('Closed')).toBeInTheDocument()
    expect(screen.getByText('Staff day').className).toContain('bg-[rgb(var(--cal-staff-soft))]')
    fireEvent.click(screen.getByRole('button', { name: /Parent–teacher meeting/ }))
    expect(onPress).toHaveBeenCalled()
  })
})

describe('RoutineMatrix', () => {
  it('spans a shared paper across its grades and says when a run has no paper', () => {
    const { container } = render(
      <RoutineMatrix
        label="Third term exam routine"
        columns={[
          { id: 'g1', label: 'Grades 1 to 3' },
          { id: 'g4', label: 'Grade 4' },
          { id: 'g5', label: 'Grade 5' },
          { id: 'g9', label: 'Grade 9' },
        ]}
        days={[
          { id: 'd1', date: '2027-02-07', papers: [{ id: 'eng-1', columns: ['g1'], title: 'English' }, { id: 'eng-4', columns: ['g4', 'g5'], title: 'English', lines: ['10:00 to 1:00'] }] },
          { id: 'd2', date: '2027-02-12', papers: [{ id: 'om', columns: ['g9'], title: 'Optional Maths', needsDate: true }] },
        ]}
      />,
    )
    const table = screen.getByRole('table', { name: 'Third term exam routine' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Day', 'Grades 1 to 3', 'Grade 4', 'Grade 5', 'Grade 9'])
    const shared = container.querySelector<HTMLElement>('[data-paper="eng-4"]')!
    expect(shared).toHaveAttribute('aria-colspan', '2')
    expect(shared.style.gridColumn).toBe('3 / span 2')
    expect(screen.getAllByText('No paper')).toHaveLength(2)
    expect(screen.getByText('Needs a date')).toBeInTheDocument()
    expect(screen.getByText('Sunday · Feb 7')).toBeInTheDocument()
  })
})
