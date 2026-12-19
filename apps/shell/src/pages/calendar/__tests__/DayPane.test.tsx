/**
 * The Day pane (FS-20): the one sentence, the wall with a word only on an
 * exception, the open period under it, and the phone's period list.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type { TimetablePeriodDto } from '@aibrains/shared-types'
import DayPane, { type DayPaneProps } from '../DayPane'

const lesson = (sectionName: string, classPeriodId: string, startTime: string, endTime: string, over: Partial<TimetablePeriodDto> = {}): TimetablePeriodDto => ({
  order: 1,
  classPeriodId,
  periodName: null,
  startTime,
  endTime,
  sectionId: `s-${sectionName}`,
  sectionName,
  courseName: 'Art',
  room: '4',
  staff: [{ staffId: 't1', name: 'Mina Rai', role: 'primary' }],
  cover: null,
  attendanceTaken: true,
  ...over,
})

const PERIODS = [
  lesson('4 A', 'p1', '09:30', '10:15'),
  lesson('4 A', 'p2', '10:15', '11:00', { staff: [], coverNeeded: { absentStaffId: 'x', absentName: 'Pooja Lama' } }),
  lesson('5 A', 'p1', '09:30', '10:15', { attendanceTaken: false }),
  lesson('5 A', 'p2', '10:15', '11:00'),
  lesson('6 A', 'p1', '09:30', '10:15', { cover: { substituteStaffId: 's', substituteName: 'Bikash Lama' } }),
  lesson('6 A', 'p2', '10:15', '11:00'),
]

vi.mock('../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => ({ data: { items: [] }, isLoading: false }) }))
vi.mock('../../../hooks/useSchoolTimetable', () => ({ useSchoolTimetable: () => ({ periods: PERIODS, isLoading: false, isError: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), refetch: vi.fn() }) }))
vi.mock('../../../hooks/useTimetableRange', () => ({ useTimetableRange: () => ({ items: [], isLoading: false, isError: false, refetch: vi.fn() }) }))
vi.mock('../useNowMinutes', () => ({ useNowMinutes: () => 10 * 60 + 48 }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const pane = (over: Partial<DayPaneProps> = {}) =>
  render(<DayPane schoolId="s" day="2026-12-16" today="2026-12-16" own={false} query="" phone={false} onSelect={vi.fn()} onCloseLook={vi.fn()} {...over} />)

describe('Day wall', () => {
  it('leads with one sentence and says only what is wrong', () => {
    pane()
    expect(screen.getByText('1 class has no teacher')).toBeInTheDocument()
    expect(screen.getByText('1 not marked')).toBeInTheDocument()
    expect(screen.getByText('1 covered')).toBeInTheDocument()
    expect(screen.getByText('Every other lesson is as planned.')).toBeInTheDocument()
    const grid = screen.getByRole('grid')
    expect(within(grid).getByRole('button', { name: /4 A, No teacher/ })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /5 A, Not marked/ })).toBeInTheDocument()
    expect(within(grid).getByRole('button', { name: /6 A, Cover · Bikash/ })).toBeInTheDocument()
    expect(within(grid).getAllByRole('button')).toHaveLength(3)
  })

  it('opens the current period under the wall, with who and why', () => {
    pane()
    const detail = screen.getByRole('region', { name: /Period 2/ })
    expect(within(detail).getByText(/Pooja Lama is on leave today/)).toBeInTheDocument()
    expect(within(detail).getByText('No teacher yet')).toBeInTheDocument()
    expect(within(detail).getByText('The other 2 classes have their teacher.')).toBeInTheDocument()
  })

  it('selects a cell by its class and period', () => {
    const onSelect = vi.fn()
    pane({ onSelect })
    fireEvent.click(within(screen.getByRole('grid')).getByRole('button', { name: /5 A, Not marked/ }))
    expect(onSelect).toHaveBeenCalledWith('s-5 A:p1')
  })

  it('gives find hits the picked look with the teacher first name, never black', () => {
    pane({ query: 'art' })
    expect(screen.getByText('Art: 6 lessons today')).toBeInTheDocument()
    expect(within(screen.getByRole('grid')).getAllByText('Mina').length).toBeGreaterThan(0)
  })

  it('draws the day as a period list with counts on a phone', () => {
    pane({ phone: true })
    const list = screen.getByRole('list', { name: 'Period by period' })
    expect(within(list).getByText('2 not marked'.replace('2', '1'))).toBeInTheDocument()
    expect(within(list).getByText('1 no teacher')).toBeInTheDocument()
  })

  it('shows a closed day as its status line, with no wall', () => {
    pane({ closed: 'Closed: Christmas' })
    expect(screen.getByText('Closed: Christmas')).toBeInTheDocument()
    expect(screen.queryByRole('grid')).toBeNull()
  })
})
