/// <reference types="@testing-library/jest-dom" />
/**
 * The classroom band (P-5 `classroom`, S11-01): today, the class, four
 * figure columns each with one link, and Students by roll. A figure that is
 * loading or could not be read is left out, never drawn as 0.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ClassroomBand } from '../ClassroomBand'
import type { ClassroomGlance } from '../useClassroomGlance'
import { OverviewTab } from '../../overview/OverviewTab'

let roster: Array<{ studentId: string; studentName: string; studentNumber?: string; rollNumber?: string }> = []
let glance: ClassroomGlance
const navigate = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ view: true, create: true, edit: true, delete: true }), usePermission: () => true }))
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolDate: () => ({ today: '2026-12-06', format: () => 'Sunday 21 Mangsir' }),
}))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch' }))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({ useClassroomStaffWrite: () => () => false }))
vi.mock('../../../../hooks/useSections', () => ({ useSectionRoster: () => ({ data: { students: roster } }) }))
vi.mock('../useClassroomGlance', () => ({ useClassroomGlance: () => glance }))
vi.mock('../../../../hooks/useScheduleResources', () => ({
  useSchoolClassPeriods: () => ({ data: { items: [{ periodId: 'p1', classPeriodName: 'First', startTime: '10:00', endTime: '10:45', sortOrder: 1 }] } }),
}))
vi.mock('../../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'], hours: null, isLoading: false }) }))

const section = {
  sectionId: 'sec',
  schoolId: 'sch',
  courseId: 'c-sci',
  courseName: 'Science',
  sectionName: 'Grade 7 A',
  primaryTeacherId: 'st-1',
  currentEnrollment: 26,
  maxEnrollment: 30,
  roomNumber: '12',
  isActive: true,
} as unknown as SectionResponseDto

const loading: ClassroomGlance = {
  grade: undefined,
  grades: undefined,
  teaches: false,
  isClassTeacher: false,
  names: undefined,
  taken: null,
  dayOff: null,
  attendanceFailed: false,
  presentToday: undefined,
  period: undefined,
  topic: undefined,
  timetable: undefined,
  term: undefined,
  examPaper: undefined,
  marks: undefined,
  month: undefined,
}

const STU_1 = '11111111-1111-4111-8111-111111111111'
const STU_2 = '22222222-2222-4222-8222-222222222222'
const STU_3 = '33333333-3333-4333-8333-333333333333'

const full: ClassroomGlance = {
  ...loading,
  grade: '7',
  names: ['Aarav Shrestha', 'Anisha Gurung', 'Bina Rai'],
  faces: [
    { id: STU_1, name: 'Aarav Shrestha' },
    { id: STU_2, name: 'Anisha Gurung' },
    { id: STU_3, name: 'Bina Rai' },
  ],
  taken: false,
  period: { kind: 'today', start: '10:30' },
  topic: 'Light: shadows and reflection',
  term: { id: 't2', name: 'Second term' },
  marks: { entered: 20, total: 26, allFinal: false },
  month: { rate: 93, absent3: 1 },
}

function renderBand(over: Partial<{ canTake: boolean; canMark: boolean }> = {}) {
  const go = vi.fn()
  render(<ClassroomBand section={section} schoolId="sch" glance={glance} go={go} canTake={over.canTake ?? true} canMark={over.canMark ?? true} />)
  return go
}

describe('ClassroomBand', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    glance = full
    roster = [
      { studentId: 'c', studentName: 'Chiran Thapa', studentNumber: 'S-4', rollNumber: '10' },
      { studentId: 'a', studentName: 'Aarav Shrestha', studentNumber: 'S-9', rollNumber: '1' },
      { studentId: 'b', studentName: 'Anisha Gurung', studentNumber: 'S-7', rollNumber: '2' },
      { studentId: 'd', studentName: 'Bina Rai', studentNumber: 'S-2', rollNumber: '3' },
    ]
  })

  it('heads with today, the period and the topic; the strip says the class and room', () => {
    renderBand()
    const band = screen.getByRole('region', { name: 'Science today' })
    expect(band).toHaveTextContent('Today· Sunday 21 Mangsir· Science 10:30 AM· Light: shadows and reflection')
    expect(within(band).getByText('26 students · Room 12')).toBeInTheDocument()
  })

  it('does not show a rate when only a few of the month\'s days are marked (#1192)', () => {
    glance = { ...full, month: { rate: 100, absent3: 0, days: { recorded: 1, expected: 25 } } }
    renderBand()
    const band = screen.getByRole('region', { name: 'Science today' })
    expect(within(band).queryByText('100%')).toBeNull()
    expect(within(band).getByText('Not marked yet')).toBeInTheDocument()
    expect(within(band).getByText('1 of 25 days marked')).toBeInTheDocument()
  })

  it('shows the rate with the days marked when most of the month is marked', () => {
    glance = { ...full, month: { rate: 94, absent3: 0, days: { recorded: 20, expected: 25 } } }
    renderBand()
    const band = screen.getByRole('region', { name: 'Science today' })
    expect(within(band).getByText('94%')).toBeInTheDocument()
    expect(within(band).getByText('20 of 25 days marked')).toBeInTheDocument()
  })

  it('draws the four columns, each with its one link', async () => {
    const go = renderBand()
    const band = screen.getByRole('region', { name: 'Science today' })
    expect(within(band).getByText('Attendance today')).toBeInTheDocument()
    expect(within(band).getByText('Not marked')).toBeInTheDocument()
    expect(within(band).getByText('93%')).toBeInTheDocument()
    expect(within(band).getByText('Second term marks')).toBeInTheDocument()
    expect(within(band).getByText('of 26 entered')).toBeInTheDocument()
    expect(within(band).getByText('Absent 3+ days')).toBeInTheDocument()
    expect(within(band).getByText('student')).toBeInTheDocument()

    await userEvent.click(within(band).getByRole('link', { name: 'Take attendance' }))
    expect(go).toHaveBeenLastCalledWith({ tab: 'progress', mode: 'attendance' })
    await userEvent.click(within(band).getByRole('link', { name: 'Enter marks' }))
    expect(navigate).toHaveBeenLastCalledWith({ search: { tab: 'progress', mode: 'marks' } })
    await userEvent.click(within(band).getByRole('link', { name: 'See who' }))
    expect(go).toHaveBeenLastCalledWith({ tab: 'people' })
  })

  it('on a holiday names it and offers no attendance (#1051)', () => {
    glance = { ...full, taken: null, dayOff: { name: 'Bibah Panchami' }, period: { kind: 'notToday' } }
    renderBand()
    expect(screen.getAllByText(/Bibah Panchami/).length).toBeGreaterThan(0)
    expect(screen.getByText('No school')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Take attendance' })).toBeNull()
  })

  it('sends Enter marks to the paper for this class in the term exam when there is one', async () => {
    glance = { ...full, examPaper: { kind: 'paper', examId: 'ex-1', examCourseId: 'ec-1', grade: '7' } }
    renderBand()
    await userEvent.click(within(screen.getByRole('region', { name: 'Science today' })).getByRole('link', { name: 'Enter marks' }))
    expect(navigate).toHaveBeenLastCalledWith({ to: '/exams/$examId', params: { examId: 'ex-1' }, search: { tab: 'marks', paper: 'ec-1', section: 'sec', grade: '7' } })
  })

  it('keeps the term sheet and says the exam has no paper for this class', async () => {
    glance = { ...full, examPaper: { kind: 'noPaper' } }
    renderBand()
    const band = screen.getByRole('region', { name: 'Science today' })
    expect(within(band).getByText('The term exam has no paper for this class yet')).toBeInTheDocument()
    await userEvent.click(within(band).getByRole('link', { name: 'Enter marks' }))
    expect(navigate).toHaveBeenLastCalledWith({ search: { tab: 'progress', mode: 'marks' } })
  })

  it('once today is taken, says how many came and links to the register', () => {
    glance = { ...full, taken: true, presentToday: 24 }
    renderBand()
    expect(screen.getByText('24')).toBeInTheDocument()
    expect(screen.getByText('of 26 present')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the register' })).toBeInTheDocument()
  })

  it('leaves out every figure still loading or unreadable, never a 0', () => {
    glance = { ...loading, month: null, marks: null, term: null }
    renderBand()
    const band = screen.getByRole('region', { name: 'Science today' })
    expect(within(band).queryByText('Attendance today')).not.toBeInTheDocument()
    expect(within(band).queryByText('This month')).not.toBeInTheDocument()
    expect(within(band).queryByText('Absent 3+ days')).not.toBeInTheDocument()
    expect(within(band).queryByText(/marks/)).not.toBeInTheDocument()
    expect(within(band).queryByText('0')).not.toBeInTheDocument()
  })

  it('offers no Take attendance link to someone who may not take it', () => {
    renderBand({ canTake: false, canMark: false })
    expect(screen.queryByRole('link', { name: 'Take attendance' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See marks' })).toBeInTheDocument()
  })

  it('lists the first three students with their IDs, and links to all of them', async () => {
    const go = renderBand()
    const panel = screen.getByRole('region', { name: 'Students' })
    const rows = within(panel).getAllByRole('listitem').map((li) => li.textContent)
    expect(rows).toEqual(['Aarav ShresthaS-9', 'Anisha GurungS-7', 'Bina RaiS-2'])
    expect(panel).toHaveTextContent('first 3')
    await userEvent.click(within(panel).getByRole('link', { name: 'All 4' }))
    expect(go).toHaveBeenLastCalledWith({ tab: 'people' })
  })
})

describe('OverviewTab (768 px and up)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    glance = full
    roster = []
  })

  it('is the band, and its links move the classroom page', async () => {
    render(<OverviewTab section={section} />)
    await userEvent.click(screen.getByRole('link', { name: 'Take attendance' }))
    expect(navigate).toHaveBeenCalledWith({ search: { tab: 'progress', mode: 'attendance' } })
  })

  it('a closed classroom offers no Take attendance', () => {
    render(<OverviewTab section={section} closed />)
    expect(screen.queryByRole('link', { name: 'Take attendance' })).not.toBeInTheDocument()
  })
})
