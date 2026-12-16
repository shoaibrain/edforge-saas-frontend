import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'

const state = vi.hoisted(() => ({
  leader: true,
  schoolId: 'school-hill' as string | null,
  calls: 0,
  date: undefined as string | undefined,
  asked: [] as string[],
  navigate: vi.fn(),
  query: {} as Record<string, unknown>,
  profile: null as unknown,
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => state.navigate, useSearch: () => (state.date ? { date: state.date } : {}) }))
vi.mock('@/lib/scheduling/access', () => ({
  useSchedulingAccess: () => ({ isLeader: state.leader, canViewScheduling: true, canEditCalendar: true }),
}))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: state.schoolId, activeSchool: { name: 'Hill School' } }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' }),
}))
vi.mock('@/hooks/useSchoolTimetable', () => ({
  useSchoolTimetable: (_school: string, date: string) => {
    state.calls += 1
    state.asked.push(date)
    return state.query
  },
}))

vi.mock('@/hooks/useShiftProfile', () => ({ useShiftProfile: () => ({ data: state.profile }) }))
vi.mock('@edforge/api-client/school-reads', () => ({ useSchoolEnabledGradeOptions: () => ({ options: [], labels: {} }) }))

import SchoolTimetablePage, { SchoolTimetable } from '../index'

const BELL = { bellScheduleId: 'b1', name: 'Morning shift', dayType: 'regular', source: 'effective_default' }

const period = (over: Record<string, unknown> = {}) => ({
  classPeriodId: 'p1',
  order: 1,
  sectionId: 's1',
  sectionName: 'Class 6 A',
  periodName: 'Period 1',
  startTime: '10:00',
  endTime: '10:45',
  room: '8',
  courseName: 'English',
  staff: [{ role: 'primary', staffId: 't1', name: 'Anita Rai' }],
  cover: null,
  attendanceTaken: true,
  ...over,
})

const service = (over: Record<string, unknown> = {}) => ({
  isLoading: false,
  isError: false,
  error: null,
  periods: [period(), period({ classPeriodId: 'p2', order: 2, periodName: 'Period 2', startTime: '10:45', endTime: '11:30', sectionId: 's2', sectionName: 'Class 7 B', courseName: 'Science', room: '12', staff: [{ role: 'primary', staffId: 't2', name: 'Bikash Shah' }] })],
  teacherLoad: [
    { staffId: 't2', name: 'Bikash Shah', periods: 6, covering: 1 },
    { staffId: 't1', name: 'Anita Rai', periods: 4, covering: 0 },
  ],
  data: { pages: [{ date: '2026-12-14', schoolId: 'school-hill', isSchoolDay: true, bell: BELL, periods: [], coverUnavailable: false }] },
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
  refetch: vi.fn(),
  ...over,
})

const back = { label: 'Back', href: '/academics/setup' }

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  state.leader = true
  state.schoolId = 'school-hill'
  state.calls = 0
  state.date = undefined
  state.asked = []
  state.navigate = vi.fn()
  state.query = service()
  state.profile = null
  setDesktop({ width: 1440, height: 900 })
})

afterEach(() => {
  resetViewport()
})

describe('access', () => {
  it('shows the scope message and reads nothing for someone who is not a leader', () => {
    state.leader = false
    render(<SchoolTimetablePage />)
    expect(screen.getByText('Only school-wide staff can see this timetable.')).toBeInTheDocument()
    expect(state.calls).toBe(0)
  })

  it('hides the whole-school view when the server refuses scope=school', () => {
    state.query = service({ isError: true, error: { response: { status: 403, data: { code: 'TIMETABLE_SCOPE', message: 'no' } } } })
    render(<SchoolTimetablePage />)
    expect(screen.getByText('Only school-wide staff can see this timetable.')).toBeInTheDocument()
    expect(screen.queryByText('Teacher load')).not.toBeInTheDocument()
  })
})

describe('the shift of each grade group', () => {
  it('names the shift each grade group follows on the chosen day', () => {
    state.profile = {
      gradeBells: [
        { gradeLevels: ['1', '2'], bell: { bellScheduleId: 'b1', name: 'Morning shift' } },
        { gradeLevels: ['9'], bell: { bellScheduleId: 'b2', name: 'Day shift' } },
      ],
    }
    render(<SchoolTimetablePage />)
    const list = screen.getByText('Shift for each grade group').closest('section') ?? document.body
    expect(within(list as HTMLElement).getByText('Morning shift')).toBeInTheDocument()
    expect(within(list as HTMLElement).getByText('Day shift')).toBeInTheDocument()
    expect(within(list as HTMLElement).getByText('Grade 1, Grade 2')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('wizard.')
  })

  it('shows no shift list when the day has no graded shifts', () => {
    render(<SchoolTimetablePage />)
    expect(screen.queryByText('Shift for each grade group')).not.toBeInTheDocument()
  })
})

describe('the day', () => {
  it("lists each period in order with its classes, then the server's teacher load", () => {
    render(<SchoolTimetable schoolId="school-hill" back={back} />)
    expect(screen.getByText('Morning shift · School default')).toBeInTheDocument()
    const first = screen.getByRole('region', { name: 'Period 1 · 10:00 AM – 10:45 AM' })
    expect(within(first).getByText('Class 6 A')).toBeInTheDocument()
    expect(within(first).getByText('English · Anita Rai · 8')).toBeInTheDocument()
    const second = screen.getByRole('region', { name: 'Period 2 · 10:45 AM – 11:30 AM' })
    expect(within(second).getByText('Class 7 B')).toBeInTheDocument()
    expect(within(first).getByText('1 class')).toBeInTheDocument()
    const load = screen.getByRole('region', { name: 'Teacher load' })
    expect(within(load).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Bikash Shah6 periods · covering 16',
      'Anita Rai4 periods4',
    ])
  })

  it('marks a covered class, and says so when today’s leave list could not be read', () => {
    state.query = service({
      periods: [period({ cover: { substituteStaffId: 't9', substituteName: 'Sita Gurung' } })],
      data: { pages: [{ date: '2026-12-14', schoolId: 'school-hill', isSchoolDay: true, bell: BELL, periods: [], coverUnavailable: true }] },
    })
    render(<SchoolTimetable schoolId="school-hill" back={back} />)
    expect(screen.getByText('Covered by Sita Gurung')).toBeInTheDocument()
    expect(screen.getByText("Cover unavailable: today's leave list could not be read.")).toBeInTheDocument()
  })

  it('pages the next classes from the cursor the server sent', async () => {
    const fetchNextPage = vi.fn()
    state.query = service({ hasNextPage: true, fetchNextPage })
    render(<SchoolTimetable schoolId="school-hill" back={back} />)
    await userEvent.click(screen.getByRole('button', { name: /Show more classes/ }))
    expect(fetchNextPage).toHaveBeenCalledTimes(1)
  })

  it('has an honest empty day', () => {
    state.query = service({ periods: [], teacherLoad: [] })
    render(<SchoolTimetable schoolId="school-hill" back={back} />)
    expect(screen.getByText('No classes are scheduled today.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Teacher load' })).not.toBeInTheDocument()
  })

  it('reads the day in the URL and moves a day at a time; a closed day says so (#1051)', () => {
    state.date = '2020-01-01'
    state.query = service({ periods: [], teacherLoad: [] })
    ;(state.query.data as { pages: Array<Record<string, unknown>> }).pages[0].isSchoolDay = false
    render(<SchoolTimetable schoolId="school-hill" back={back} />)
    expect(state.asked).toContain('2020-01-01')
    expect(screen.getByText('No school on this day.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
    expect(state.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { date: '2020-01-02' } }))
  })

  it('is a pushed phone screen under the same title', () => {
    setPhone()
    render(<SchoolTimetablePage />)
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', title: 'Whole-school timetable' })
  })
})
