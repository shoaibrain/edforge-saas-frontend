/**
 * Calendar app kit (#717 CK-03a): the N1/N6/N7 Mangsir 2083 fixture (today
 * Tuesday 15 Mangsir, 1 Dec 2026) on desktop, iPad portrait and phone, in
 * English and Nepali.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { useLayoutEffect, useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../test-utils/phone'
import {
  CalendarShell,
  CalendarToolbar,
  EventChip,
  LayerList,
  MiniMonth,
  MonthView,
  type CalendarEvent,
  type CalendarLayer,
} from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  resetViewport()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const TODAY = '2026-12-01'

const MANGSIR: CalendarEvent[] = [
  { id: 'ut3', title: 'Unit test 3', role: 'exam', start: '2026-11-17', end: '2026-11-22' },
  { id: 'fees', title: 'Mangsir fees due', role: 'fee', start: '2026-11-25' },
  { id: 'marks', title: 'Marks due · Unit test 3', role: 'exam', start: '2026-12-02' },
  { id: 'early', title: 'Classes end early', role: 'event', start: '2026-12-04', time: '13:00' },
  { id: 'ptm', title: 'Parent–teacher meeting', role: 'event', start: '2026-12-04', time: '13:15' },
  { id: 'training', title: 'Staff training · students off', role: 'staff', start: '2026-12-09' },
  { id: 'bibah', title: 'Bibah Panchami', role: 'closure', start: '2026-12-13' },
]

const LAYERS: CalendarLayer[] = [
  { id: 'events', label: 'School events', role: 'event', on: true },
  { id: 'closures', label: 'Closures and holidays', role: 'closure', on: true },
  { id: 'terms', label: 'Terms and exam weeks', role: 'exam', on: true },
  { id: 'staff', label: 'Staff days', role: 'staff', on: true },
  { id: 'fees', label: 'Fee due dates', role: 'fee', on: true, owner: 'Finance', group: 'other', detail: 'Bills due each day' },
  { id: 'leave', label: 'Staff leave', role: 'leave', on: false, owner: 'People', group: 'other' },
]

describe('MonthView', () => {
  it('draws Mangsir 2083 per N1: BS weeks, AD small, bands across rows, chips, closures and the day off', () => {
    render(<MonthView year={2083} month={8} today={TODAY} selected="2026-12-11" events={MANGSIR} />)
    const grid = screen.getByRole('grid', { name: 'Mangsir 2083' })
    const headers = within(grid).getAllByRole('columnheader').map((h) => h.textContent)
    // The day off reads in its cells; the header is the weekday alone (Round 4 C-09).
    expect(headers).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(within(grid).getAllByRole('row')).toHaveLength(6)

    const today = within(grid).getByRole('button', { name: /Tuesday, 15 Mangsir 2083 · Dec 1, 2026/ })
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(today.className).toContain('bg-[rgb(var(--cal-today))]')
    expect(grid.querySelector('[data-day="2026-11-17"]')!.textContent).toContain('Nov 17')

    const bands = grid.querySelectorAll('[aria-label="Exam · Unit test 3"]')
    expect(bands).toHaveLength(2)
    expect(bands[0].className).toContain('rounded-e-none')
    expect(bands[0].className).toContain('bg-[rgb(var(--cal-exam-soft))]')
    expect(bands[1].className).toContain('rounded-s-none')

    const fee = grid.querySelector('[data-role="fee"]')!
    expect(fee).toHaveAttribute('data-variant', 'dot')
    expect(fee.querySelector('.bg-\\[rgb\\(var\\(--cal-fee\\)\\)\\]')).not.toBeNull()

    const friday = grid.querySelector('[data-day="2026-12-04"]')!
    expect(within(friday as HTMLElement).getByText('1:00')).toBeInTheDocument()
    expect(within(friday as HTMLElement).getByText('Parent–teacher meeting')).toBeInTheDocument()

    const closed = grid.querySelector('[data-day="2026-12-13"]')!
    expect(closed).toHaveAttribute('data-closed')
    expect(closed.className).toContain('bg-[rgb(var(--cal-closed-fill))]')
    expect(closed.textContent).toContain('Bibah Panchami · closed')

    const saturday = within(grid).getByRole('button', { name: /Saturday, 12 Mangsir 2083/ })
    expect(saturday.className).toContain('text-[rgb(var(--cal-day-off-text))]')
    expect(saturday.closest('[role="gridcell"]')!.textContent).toContain('Day off')

    expect(grid.querySelector('[data-day="2026-12-11"]')).toHaveAttribute('aria-selected', 'true')
  })

  it('shows "+N more" when a day overflows and reports days, events and more', () => {
    const onSelectDay = vi.fn()
    const onSelectEvent = vi.fn()
    const onMore = vi.fn()
    const busy = [...MANGSIR, { id: 'choir', title: 'Choir', role: 'event' as const, start: '2026-12-04', time: '14:00' }]
    render(
      <MonthView
        year={2083}
        month={8}
        today={TODAY}
        events={busy}
        onSelectDay={onSelectDay}
        onSelectEvent={onSelectEvent}
        onMore={onMore}
      />,
    )
    const friday = document.querySelector<HTMLElement>('[data-day="2026-12-04"]')!
    expect(within(friday).queryByText('Choir')).toBeNull()
    fireEvent.click(within(friday).getByRole('button', { name: '1 more item on 18 Mangsir' }))
    expect(onMore).toHaveBeenCalledWith('2026-12-04')
    expect(within(friday).getByText('+1 more')).toBeInTheDocument()

    fireEvent.click(within(friday).getByRole('button', { name: /Classes end early/ }))
    expect(onSelectEvent).toHaveBeenCalledWith(expect.objectContaining({ id: 'early' }))
    fireEvent.click(screen.getByRole('button', { name: /Monday, 21 Mangsir 2083/ }))
    expect(onSelectDay).toHaveBeenCalledWith('2026-12-07', expect.objectContaining({ inMonth: true }))
  })

  it('moves by day and week with the keyboard and changes month with PageDown', () => {
    const onMonthChange = vi.fn()
    render(<MonthView year={2083} month={8} today={TODAY} events={MANGSIR} onMonthChange={onMonthChange} />)
    const today = screen.getByRole('button', { name: /15 Mangsir 2083/ })
    expect(today).toHaveAttribute('tabindex', '0')
    today.focus()
    fireEvent.keyDown(today, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /16 Mangsir 2083/ }))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /23 Mangsir 2083/ }))
    fireEvent.keyDown(document.activeElement!, { key: 'PageDown' })
    expect(onMonthChange).toHaveBeenCalledWith({ year: 2083, month: 9 })
  })

  it('keeps focus on the day when PageDown or ArrowDown past the last row changes the month', async () => {
    const Controlled = () => {
      const [m, setM] = useState({ year: 2083, month: 8 })
      // The router answers a month change a moment later, not in the same render.
      return <MonthView year={m.year} month={m.month} today={TODAY} events={MANGSIR} onMonthChange={(n) => void Promise.resolve().then(() => setM(n))} />
    }
    render(<Controlled />)
    const today = screen.getByRole('button', { name: /15 Mangsir 2083/ })
    today.focus()
    fireEvent.keyDown(today, { key: 'PageDown' })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /15 Poush 2083/ })))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    await waitFor(() => expect(screen.getByRole('grid', { name: 'Magh 2083' })).toBeInTheDocument())
    await waitFor(() => expect(document.activeElement?.tagName).toBe('BUTTON'))
  })

  it('hands focus to the new month in the same commit, so it never rests on the page', () => {
    const seen: unknown[] = []
    const Controlled = () => {
      const [m, setM] = useState({ year: 2083, month: 8 })
      // Runs after MonthView's own layout effects and before the browser can paint or take a key.
      useLayoutEffect(() => void seen.push(document.activeElement?.getAttribute('data-bs')), [m])
      return <MonthView year={m.year} month={m.month} today={TODAY} events={MANGSIR} onMonthChange={setM} />
    }
    render(<Controlled />)
    const today = screen.getByRole('button', { name: /15 Mangsir 2083/ })
    today.focus()
    fireEvent.keyDown(today, { key: 'PageDown' })
    fireEvent.keyDown(document.activeElement!, { key: 'PageUp' })
    expect(seen).toEqual([null, '2083-9-15', '2083-8-15'])
  })

  it('speaks Nepali: Devanagari digits and the one name table', async () => {
    await i18n.changeLanguage('ne')
    render(<MonthView year={2083} month={8} today={TODAY} events={MANGSIR} />)
    const grid = screen.getByRole('grid', { name: 'मंसिर २०८३' })
    expect(within(grid).getAllByRole('columnheader')[0].textContent).toBe('आइत')
    expect(grid.querySelector('[data-day="2026-12-13"]')!.textContent).toContain('Bibah Panchami · बन्द')
    expect(within(grid).getByRole('button', { name: /मंगलबार, १५ मंसिर २०८३/ })).toHaveAttribute('aria-current', 'date')
    expect(grid.textContent).not.toMatch(/\b1[0-9]\b/)
  })
})

describe('EventChip', () => {
  it('colours by role: exams academics, staff days people, fee dates finance, events neutral', () => {
    const { container } = render(
      <>
        <EventChip event={{ id: 'a', title: 'Exam', role: 'exam', start: TODAY }} />
        <EventChip event={{ id: 'b', title: 'Training', role: 'staff', start: TODAY }} />
        <EventChip event={{ id: 'c', title: 'Fees', role: 'fee', start: TODAY }} variant="dot" />
        <EventChip event={{ id: 'd', title: 'Fair', role: 'event', start: TODAY, time: '13:45' }} />
      </>,
    )
    const [exam, staff, fee, fair] = Array.from(container.querySelectorAll('[data-role]'))
    expect(exam.className).toContain('--cal-exam-soft')
    expect(staff.className).toContain('--cal-staff-soft')
    expect(fee.innerHTML).toContain('--cal-fee')
    expect(fair).toHaveAttribute('data-variant', 'dot')
    expect(fair.innerHTML).toContain('--cal-event')
    expect(fair).toHaveAccessibleName('School event · 1:45 · Fair')
  })
})

describe('LayerList', () => {
  it('lists the layers as checkboxes with their owners in the sidebar', () => {
    const onToggle = vi.fn()
    render(<LayerList layers={LAYERS} onToggle={onToggle} footer="What you see depends on your role." />)
    expect(screen.getByRole('heading', { name: 'Calendars' })).toBeInTheDocument()
    const fees = screen.getByRole('checkbox', { name: /Fee due dates/ })
    expect(fees).toHaveAttribute('aria-checked', 'true')
    expect(fees.textContent).toContain('Finance')
    expect(screen.getByRole('checkbox', { name: /Staff leave/ })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(fees)
    expect(onToggle).toHaveBeenCalledWith('fees', false)
  })

  it('groups switches by section in the phone sheet (N7)', () => {
    const onToggle = vi.fn()
    render(<LayerList layers={LAYERS} onToggle={onToggle} variant="sheet" />)
    expect(screen.getByRole('heading', { name: 'School' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Finance and people' })).toBeInTheDocument()
    const leave = screen.getByRole('switch', { name: 'Staff leave' })
    expect(leave).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(leave)
    expect(onToggle).toHaveBeenCalledWith('leave', true)
    expect(screen.getByText('Bills due each day')).toBeInTheDocument()
  })
})

describe('CalendarToolbar', () => {
  it('titles the month with its AD range, term and school days, and switches view', () => {
    const onToday = vi.fn()
    const onPrevious = vi.fn()
    const onNext = vi.fn()
    const onViewChange = vi.fn()
    render(
      <CalendarToolbar
        month={{ year: 2083, month: 8 }}
        term="Term 3"
        schoolDays={25}
        view="month"
        onToday={onToday}
        onPrevious={onPrevious}
        onNext={onNext}
        onViewChange={onViewChange}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Mangsir 2083' })).toBeInTheDocument()
    expect(screen.getByText('Nov 17 – Dec 15, 2026 · 29 days · Term 3 · 25 school days')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect([onToday, onPrevious, onNext].every((f) => f.mock.calls.length === 1)).toBe(true)
    expect(screen.getByRole('radio', { name: 'Month' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Term' }))
    expect(onViewChange).toHaveBeenCalledWith('schedule')
  })

  it('names both AD years when the BS month crosses the AD new year', () => {
    render(<CalendarToolbar month={{ year: 2083, month: 9 }} view="month" onToday={() => {}} onPrevious={() => {}} onNext={() => {}} onViewChange={() => {}} />)
    expect(screen.getByText(/^Dec 16, 2026 – Jan \d+, 2027$/)).toBeInTheDocument()
  })
})

describe('MiniMonth', () => {
  it('shows the compact BS month and steps months', () => {
    const onMonthChange = vi.fn()
    render(<MiniMonth year={2083} month={8} today={TODAY} onMonthChange={onMonthChange} />)
    expect(screen.getByRole('heading', { name: 'Mangsir 2083' })).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: 'Mangsir 2083' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(onMonthChange).toHaveBeenCalledWith({ year: 2083, month: 9 })
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(onMonthChange).toHaveBeenCalledWith({ year: 2083, month: 7 })
  })
})

describe('CalendarShell', () => {
  const shell = (props: Partial<Parameters<typeof CalendarShell>[0]> = {}) => (
    <CalendarShell
      sidebar={<p>Sidebar</p>}
      toolbar={<p>Toolbar</p>}
      subtitle="Term 3 · 57 school days left"
      phoneView="schedule"
      onPhoneViewChange={() => {}}
      {...props}
    >
      <p>View</p>
    </CalendarShell>
  )

  it('desktop: the view takes the whole width; Calendars opens the month and the calendars in a popover', () => {
    setDesktop({ width: 1440, height: 900 })
    render(shell())
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.getByText('Toolbar')).toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: 'Calendars' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(screen.getByRole('dialog', { name: 'Month and calendars' })).toHaveTextContent('Sidebar')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })

  it('iPad portrait: the same popover, and Esc closes it and returns focus', () => {
    setDesktop({ width: 820, height: 1180 })
    render(shell())
    const toggle = screen.getByRole('button', { name: 'Calendars' })
    fireEvent.click(toggle)
    expect(screen.getByRole('dialog', { name: 'Month and calendars' })).toHaveTextContent('Sidebar')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(toggle)
  })

  it('the toolbar draws the Calendars button first in its controls, and never truncates the title', () => {
    setDesktop({ width: 1024, height: 768 })
    render(
      <CalendarShell sidebar={<p>Sidebar</p>} toolbar={<CalendarToolbar month={{ year: 2083, month: 8 }} view="month" onViewChange={() => {}} onToday={() => {}} onPrevious={() => {}} onNext={() => {}} />} phoneView="schedule" onPhoneViewChange={() => {}}>
        <p>View</p>
      </CalendarShell>,
    )
    const toolbar = screen.getByRole('toolbar')
    const buttons = within(toolbar).getAllByRole('button').map((b) => b.textContent)
    expect(buttons.slice(0, 2)).toEqual(['Calendars', 'Today'])
    const title = within(toolbar).getByRole('heading', { level: 1, name: 'Mangsir 2083' })
    expect(title.className).not.toMatch(/truncate/)
  })

  it('phone: a large title, then Schedule | Day | Month, and no sidebar', () => {
    setPhone()
    const onPhoneViewChange = vi.fn()
    render(shell({ onPhoneViewChange }))
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeInTheDocument()
    expect(screen.getByText('Term 3 · 57 school days left')).toBeInTheDocument()
    expect(screen.queryByText('Sidebar')).toBeNull()
    expect(screen.queryByText('Toolbar')).toBeNull()
    const group = screen.getByRole('radiogroup', { name: 'View' })
    expect(within(group).getAllByRole('radio').map((b) => b.textContent)).toEqual(['Term', 'Day', 'Month'])
    expect(within(group).getByRole('radio', { name: 'Term' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(group).getByRole('radio', { name: 'Month' }))
    expect(onPhoneViewChange).toHaveBeenCalledWith('month')
  })

  it('phone in Nepali: पात्रो with the views in Nepali', async () => {
    setPhone()
    await i18n.changeLanguage('ne')
    render(shell())
    expect(screen.getByRole('heading', { level: 1, name: 'पात्रो' })).toBeInTheDocument()
    expect(within(screen.getByRole('radiogroup', { name: 'दृश्य' })).getAllByRole('radio').map((b) => b.textContent)).toEqual([
      'सत्र',
      'दिन',
      'महिना',
    ])
  })
})
