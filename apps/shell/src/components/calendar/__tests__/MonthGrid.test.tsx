import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { testT } from './test-t'

vi.mock('@edforge/i18n', async () => {
  const { testT: t } = await import('./test-t')
  return { useTranslation: () => ({ t }) }
})

import { MonthGrid } from '../MonthGrid'
import { monthOf } from '../months'
import type { CalendarMark, CalendarTerm } from '../types'

const TODAY = '2026-11-28' // Saturday, 12 Mangsir 2083
const terms: CalendarTerm[] = [
  { id: 't1', name: 'Term 1', start: '2026-04-20', end: '2026-11-30', color: 'teal', exams: [{ start: '2026-11-23', end: '2026-11-27', name: 'Midterm' }] },
  { id: 't2', name: 'Term 2', start: '2026-12-03', end: '2027-03-30', color: 'blue', exams: [{ start: '2026-12-14', end: '2026-12-15' }] },
]
const marks: CalendarMark[] = [
  { id: 'h1', kind: 'holiday', name: 'Founders Day', start: '2026-11-28' },
  { id: 'e1', kind: 'event', name: 'Sports Week', start: '2026-12-01', end: '2026-12-02' },
]

function renderGrid(props: Partial<Parameters<typeof MonthGrid>[0]> = {}) {
  return render(
    <MonthGrid
      month={monthOf(TODAY, 'bikram_sambat')}
      calendar="bikram_sambat"
      weekStartsOn="sunday"
      terms={terms}
      marks={marks}
      today={TODAY}
      language="en"
      {...props}
    />,
  )
}

const weeks = () => screen.getAllByTestId('week')
const leadingBlanks = () => {
  const cells = Array.from(weeks()[0].children)
  return cells.findIndex((cell) => cell.tagName === 'BUTTON')
}
const DETAILS = /^\{calendar\.details\.label\|date=/
const details = () => screen.queryByRole('region', { name: DETAILS })
const dayButtons = () => screen.getAllByRole('button').filter((b) => b.hasAttribute('data-day'))
const day = (iso: string) => dayButtons().find((b) => b.getAttribute('data-day') === iso)!

describe('MonthGrid layout', () => {
  it('lays a BS month out in seven columns with the right leading blanks for either week start', () => {
    // 1 Mangsir 2083 is Tuesday 17 Nov 2026; Mangsir 2083 has 29 days.
    const { unmount } = renderGrid({ weekStartsOn: 'sunday' })
    expect(screen.getByTestId('weekday-headers')).toHaveClass('grid-cols-7')
    expect(screen.getByTestId('weekday-headers').children).toHaveLength(7)
    weeks().forEach((week) => {
      expect(week).toHaveClass('grid-cols-7')
      expect(week.children).toHaveLength(7)
    })
    expect(leadingBlanks()).toBe(2)
    expect(dayButtons()).toHaveLength(29)
    expect(dayButtons()[0]).toHaveAttribute('data-day', '2026-11-17')
    unmount()

    renderGrid({ weekStartsOn: 'monday' })
    expect(leadingBlanks()).toBe(1)
    expect(within(screen.getByTestId('weekday-headers')).getAllByTitle(/day$/)[0]).toHaveAttribute('title', 'Monday')
  })

  it('lays a Gregorian month out from its first day', () => {
    // 1 November 2026 is a Sunday.
    const month = monthOf(TODAY, 'gregorian')
    const { unmount } = renderGrid({ month, calendar: 'gregorian', weekStartsOn: 'sunday' })
    expect(leadingBlanks()).toBe(0)
    expect(dayButtons()).toHaveLength(30)
    unmount()
    renderGrid({ month, calendar: 'gregorian', weekStartsOn: 'monday' })
    expect(leadingBlanks()).toBe(6)
    weeks().forEach((week) => expect(week.children).toHaveLength(7))
  })

  it('leaves days outside the month blank rather than buttons', () => {
    renderGrid()
    const blanks = document.querySelectorAll('[data-blank="true"]')
    expect(blanks.length).toBeGreaterThan(0)
    blanks.forEach((blank) => {
      expect(blank.tagName).toBe('DIV')
      expect(blank).toBeEmptyDOMElement()
    })
  })
})

describe('MonthGrid day buttons', () => {
  it('makes every day a 44px button with its full spoken label', () => {
    renderGrid()
    for (const button of dayButtons()) {
      expect(button.className).toMatch(/(^|\s)(min-h-11|h-11)(\s|$)/)
      expect(button.getAttribute('aria-label')).toMatch(/^\{calendar\.dayDateBs\|weekday=\w+day,bs=\d+ Mangsir 2083,ad=\w+ \d+, 2026\}/)
    }
    expect(day(TODAY)).toHaveAttribute(
      'aria-label',
      [
        testT('calendar.dayDateBs', { weekday: 'Saturday', bs: '12 Mangsir 2083', ad: 'November 28, 2026' }),
        testT('calendar.today'),
        testT('calendar.holiday', { name: 'Founders Day' }),
        'Term 1',
      ].join(' · '),
    )
    expect(day('2026-11-25').getAttribute('aria-label')).toContain(testT('calendar.exam', { name: 'Midterm' }))
    expect(day('2026-12-01').getAttribute('aria-label')).toContain(testT('calendar.event', { name: 'Sports Week' }))
    expect(day('2026-12-14').getAttribute('aria-label')).toContain(
      testT('calendar.exam', { name: testT('calendar.examOfTerm', { term: 'Term 2' }) }),
    )
    expect(day('2026-12-14').getAttribute('aria-label')).toMatch(/ · Term 2$/)
  })

  it('shows the BS day large and the AD day small in a BS school, the AD day alone in a Gregorian one', () => {
    const { unmount } = renderGrid()
    expect(day(TODAY)).toHaveTextContent(/^1228$/)
    expect(day('2026-12-01')).toHaveTextContent('Dec 1')
    unmount()
    renderGrid({ month: monthOf(TODAY, 'gregorian'), calendar: 'gregorian' })
    expect(day(TODAY)).toHaveTextContent(/^28$/)
    expect(day(TODAY).getAttribute('aria-label')).toMatch(/^\{calendar\.dayDateAd\|weekday=Saturday,ad=November 28, 2026\}/)
  })

  it('marks today for assistive tech too', () => {
    renderGrid()
    expect(day(TODAY)).toHaveAttribute('aria-current', 'date')
    expect(dayButtons().filter((b) => b.hasAttribute('aria-current'))).toHaveLength(1)
  })
})

describe('MonthGrid details row', () => {
  it('opens under the tapped day\'s week, lists what is on, and closes on a second tap', async () => {
    const user = userEvent.setup()
    renderGrid()
    expect(details()).toBeNull()
    await user.click(day(TODAY))

    const region = details()!
    expect(day(TODAY)).toHaveAttribute('aria-expanded', 'true')
    expect(day(TODAY)).toHaveAttribute('aria-controls', region.id)
    // Directly under the week holding the day.
    expect(region.previousElementSibling).toContainElement(day(TODAY))
    expect(within(region).getByText(testT('calendar.today'))).toBeInTheDocument()
    expect(within(region).getByText(testT('calendar.holiday', { name: 'Founders Day' }))).toBeInTheDocument()
    expect(within(region).getByText('Term 1')).toBeInTheDocument()

    await user.click(day(TODAY))
    expect(details()).toBeNull()
    expect(day(TODAY)).toHaveAttribute('aria-expanded', 'false')
  })

  it('lists events and exams, and says when a day is outside every term', async () => {
    const user = userEvent.setup()
    renderGrid()
    await user.click(day('2026-12-01'))
    let region = details()!
    expect(within(region).getByText(testT('calendar.event', { name: 'Sports Week' }))).toBeInTheDocument()
    expect(within(region).getByText(testT('calendar.details.noTerm'))).toBeInTheDocument()

    await user.click(day('2026-11-25'))
    region = details()!
    expect(within(region).getByText(testT('calendar.exam', { name: 'Midterm' }))).toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: DETAILS })).toHaveLength(1)

    await user.click(day('2026-12-08'))
    expect(within(details()!).getByText(testT('calendar.details.nothing'))).toBeInTheDocument()
  })

  it('works from the keyboard: Enter opens, arrows move, Escape closes', async () => {
    const user = userEvent.setup()
    renderGrid()
    day(TODAY).focus()
    await user.keyboard('{Enter}')
    expect(details()!).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(details()).toBeNull()
    expect(day(TODAY)).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(day('2026-11-29')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(day('2026-11-22')).toHaveFocus()
    await user.keyboard(' ')
    expect(day('2026-11-22')).toHaveAttribute('aria-expanded', 'true')
  })

  it('closes from its close button and returns focus to the day', async () => {
    const user = userEvent.setup()
    renderGrid()
    await user.click(day(TODAY))
    await user.click(screen.getByRole('button', { name: testT('calendar.details.close') }))
    expect(details()).toBeNull()
    expect(day(TODAY)).toHaveFocus()
  })
})

describe('MonthGrid chrome', () => {
  it('names the terms of the month and keys every colour in words', () => {
    renderGrid()
    const termList = screen.getByRole('list', { name: testT('calendar.month.terms') })
    expect(within(termList).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Term 1', 'Term 2'])
    const legend = screen.getByRole('list', { name: testT('calendar.legend.label') })
    for (const text of ['Term 1', 'Term 2', testT('calendar.today'), testT('calendar.legend.holiday'), testT('calendar.legend.event'), testT('calendar.legend.exam')]) {
      expect(within(legend).getByText(text)).toBeInTheDocument()
    }
  })

  it('offers previous and next month buttons when asked', async () => {
    const user = userEvent.setup()
    const onPrev = vi.fn()
    const onNext = vi.fn()
    renderGrid({ onPrev, onNext, footer: <p>footer here</p> })
    await user.click(screen.getByRole('button', { name: testT('calendar.prevMonth') }))
    await user.click(screen.getByRole('button', { name: testT('calendar.nextMonth') }))
    expect(onPrev).toHaveBeenCalledOnce()
    expect(onNext).toHaveBeenCalledOnce()
    expect(screen.getByText('footer here')).toBeInTheDocument()
  })
})

describe('MonthGrid in Nepali', () => {
  it('uses Devanagari digits, Nepali month and weekday names', () => {
    renderGrid({ language: 'ne' })
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('मंसिर २०८३')
    const headers = within(screen.getByTestId('weekday-headers'))
    expect(headers.getByTitle('आइतबार')).toHaveTextContent('आइत')
    expect(day(TODAY)).toHaveTextContent('१२२८')
    expect(day(TODAY).textContent).not.toMatch(/\d/)
    expect(day(TODAY).getAttribute('aria-label')).toMatch(/^\{calendar\.dayDateBs\|weekday=शनिबार,bs=१२ मंसिर २०८३,ad=[^|]*२८[^|]*\}/)
  })
})
