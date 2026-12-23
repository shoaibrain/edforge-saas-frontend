import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarItem, CalendarRange, LayerId } from '@edforge/ui'

// Alder Ridge School, Wednesday February 10, 2027, 10:48 AM (shell/calendar/week, admin).
const ITEMS: CalendarItem[] = [
  { id: 'c2', kind: 'drill', title: 'Fire drill, whole school', start: '2027-02-10', startMinute: 600, endMinute: 615, where: 'Assembly points', who: 'Everyone in the building', say: 'The alarm sounds at 10:00 AM.', next: { label: 'See the drill plan', href: '/calendar/drill' } },
  { id: 'bf', kind: 'fees', title: 'February tuition goes out', start: '2027-02-10' },
]
const reads: { range: CalendarRange; hidden: ReadonlySet<LayerId> }[] = []
const ready = { isLoading: false, isError: false, retry: () => {} }

vi.mock('../../../../components/calendar', async () => {
  const { createKindRegistry } = await import('@edforge/ui')
  const kinds = createKindRegistry()
  return {
    useSchoolWeek: () => ({ ...ready, days: [1, 2, 3, 4, 5] }),
    useSchoolBell: () => ({ ...ready, bell: [
      { id: 'p1', name: 'Period 1', start: 570, end: 615 },
      { id: 'p2', name: 'Period 2', start: 615, end: 660 },
      { id: 'p3', name: 'Period 3', start: 660, end: 705 },
    ] }),
    useOwnPeriods: () => ({ ...ready, periods: [] }),
    useSchoolTerm: () => ({ ...ready, term: { name: 'Winter term', start: '2026-11-30', end: '2027-02-26', week: 9 } }),
    useCalendarRead: (range: CalendarRange, o: { hidden: ReadonlySet<LayerId>; find: string }) => {
      reads.push({ range, hidden: o.hidden })
      const items = ITEMS.filter((i) => i.start >= range.from && i.start <= range.to && !(o.hidden.has('fees') && i.kind === 'fees'))
      return { ...ready, kinds, read: { items, failed: [], layers: [
        { id: 'events', count: 1, hidden: o.hidden.has('events'), absent: false, unavailable: false },
        { id: 'fees', count: 1, hidden: o.hidden.has('fees'), absent: false, unavailable: false },
      ] } }
    },
  }
})
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), useSchoolToday: () => '2027-02-10' }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver', weekStartsOn: 'sunday' }) }))

import { CalendarWeekPage } from '../CalendarWeekPage'

describe('Calendar, week (admin, desktop)', () => {
  beforeEach(() => {
    reads.length = 0
  })

  it('heads the week with its dates and the week of the term', () => {
    render(<CalendarWeekPage persona="admin" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Calendar' })).toBeInTheDocument()
    expect(screen.getByText('February 8 to 12, 2027')).toBeInTheDocument()
    expect(screen.getByText('Week 9 of winter term')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Showing: Whole school' })).toBeInTheDocument()
  })

  it('opens the quick look of a tapped item, with its next step', () => {
    render(<CalendarWeekPage persona="admin" />)
    fireEvent.click(screen.getByRole('button', { name: /Fire drill, whole school/ }))
    const look = screen.getByRole('dialog', { name: /Fire drill, whole school/ })
    expect(within(look).getByRole('link', { name: 'See the drill plan' })).toHaveAttribute('href', '/calendar/drill')
  })

  it('hides a layer when its chip is tapped', () => {
    render(<CalendarWeekPage persona="admin" />)
    fireEvent.click(screen.getByRole('button', { name: /^Fees/ }))
    expect(reads.at(-1)!.hidden.has('fees')).toBe(true)
    expect(screen.queryByText('February tuition goes out')).toBeNull()
  })

  it('moves a week with ← and →, and back with T', () => {
    render(<CalendarWeekPage persona="admin" />)
    act(() => void fireEvent.keyDown(document.body, { key: 'ArrowRight' }))
    expect(screen.getByText('February 15 to 19, 2027')).toBeInTheDocument()
    expect(reads.at(-1)!.range).toEqual({ from: '2027-02-14', to: '2027-02-20' })
    act(() => void fireEvent.keyDown(document.body, { key: 'ArrowLeft' }))
    act(() => void fireEvent.keyDown(document.body, { key: 'ArrowLeft' }))
    expect(screen.getByText('February 1 to 5, 2027')).toBeInTheDocument()
    act(() => void fireEvent.keyDown(document.body, { key: 't' }))
    expect(screen.getByText('February 8 to 12, 2027')).toBeInTheDocument()
  })

  it('names a teacher’s calendar as their own', () => {
    render(<CalendarWeekPage persona="teacher" />)
    expect(screen.getByRole('button', { name: 'Showing: Yours' })).toBeInTheDocument()
  })
})
