import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'

const state = vi.hoisted(() => ({ leader: false, items: [] as unknown[] }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children, search }: { children: unknown; search: { date: string } }) => <a href={`/academics/setup/timetable?date=${search.date}`}>{children as string}</a> }))
vi.mock('../../../lib/scheduling/access', () => ({ useSchedulingAccess: () => ({ isLeader: state.leader }) }))
vi.mock('../../../hooks/useTimetableRange', () => ({ useTimetableRange: () => ({ items: state.items }) }))

import { DayClasses } from '../DayClasses'

const meeting = (sectionId: string, start: string, courseName: string, sectionName: string) => ({
  date: '2026-12-16', order: 1, classPeriodId: `p-${start}`, periodName: 'Period 1', startTime: start, endTime: '06:35',
  sectionId, sectionName, courseName, room: '101', staff: [], cover: null,
})

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  state.leader = false
  state.items = []
})

describe("Calendar Day: the caller's classes (#1245)", () => {
  it("lists a teacher's classes that day on the schedule preview", () => {
    state.items = [meeting('s1', '06:00', 'Mathematics', '4A'), meeting('s2', '06:35', 'Mathematics', '6A')]
    render(<DayClasses schoolId="school" day="2026-12-16" />)
    expect(screen.getByRole('region', { name: 'Your classes this day' })).toBeInTheDocument()
    expect(screen.getByText('Mathematics · 4A')).toBeInTheDocument()
    expect(screen.getByText('Mathematics · 6A')).toBeInTheDocument()
    expect(screen.queryByText(/whole-school timetable/)).not.toBeInTheDocument()
  })

  it('links a leader to the whole-school timetable for the day', () => {
    state.leader = true
    render(<DayClasses schoolId="school" day="2026-12-16" />)
    expect(screen.getByRole('link', { name: /See the whole-school timetable for this day/ })).toHaveAttribute('href', '/academics/setup/timetable?date=2026-12-16')
  })

  it('shows nothing to a non-leader with no classes', () => {
    const { container } = render(<DayClasses schoolId="school" day="2026-12-16" />)
    expect(container).toBeEmptyDOMElement()
  })
})
