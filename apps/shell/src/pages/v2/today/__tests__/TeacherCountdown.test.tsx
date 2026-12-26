import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { TeacherCountdown } from '../TeacherCountdown'

const state = vi.hoisted(() => ({ startDate: '2026-08-24', classes: [] as object[] }))
const ready = (data: unknown) => ({ state: 'ready', data })

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: [{ startDate: state.startDate, endDate: '2027-06-04' }] }),
}))
vi.mock('@edforge/api-client/hooks', () => ({
  useSectionsSummary: () => ready({ items: state.classes }),
  useSectionRoster: () => ready({ students: [{ studentId: 's1', studentName: 'Ethan Carter' }, { studentId: 's2', studentName: 'Zoe Miller' }] }),
  useTimetable: () => ready({ periods: [{ sectionId: 'math', sectionName: 'Grade 8 B', courseName: 'Math', room: 'Room 203', startTime: '09:30' }] }),
}))
vi.mock('@edforge/date-utils', () => ({ schoolToday: () => '2026-08-21' }))
vi.mock('../../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => ({ data: { items: [{ isAcademic: true, startTime: '09:30' }] } }) }))
vi.mock('../../../../hooks/useHomeData', () => ({ useHomeAcademicYear: () => ({ data: null, isLoading: false }) }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../../../services/tenant.service', () => ({}))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '11:20' }))
vi.mock('../NewSchoolSetup', () => ({
  NewSchoolPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Headline: ({ title }: { title: string }) => <h1>{title}</h1>,
}))

const page = () => render(<TeacherCountdown schoolId="school-1"><p>ordinary Today</p></TeacherCountdown>)

describe('TeacherCountdown', () => {
  beforeEach(() => {
    state.startDate = '2026-08-24'
    state.classes = [{ sectionId: 'home', sectionName: 'Grade 8 B' }]
  })

  it('shows the class to try attendance on before the first day, saving nothing', () => {
    page()
    expect(screen.getByRole('heading', { name: 'Grade 8 B, Monday at 9:30 AM' })).toBeInTheDocument()
    expect(screen.getByText('All 2 are here')).toBeInTheDocument()
    expect(screen.getByText('Attendance, then Math · Room 203')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Zoe/ }))
    expect(screen.getByText('1 here, 1 absent')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Zoe/ }))
    expect(screen.getByText('All 2 are here')).toBeInTheDocument()
  })

  it('keeps the ordinary Today once school has begun, or without a class of their own', () => {
    state.startDate = '2026-08-21'
    page().unmount()
    state.startDate = '2026-08-24'
    state.classes = [{ sectionId: 'math', sectionName: 'Grade 8 B', courseId: 'c1' }]
    page()
    expect(screen.getByText('ordinary Today')).toBeInTheDocument()
  })
})
