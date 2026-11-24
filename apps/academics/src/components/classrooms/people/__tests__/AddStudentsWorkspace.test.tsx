/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { SectionResponseDto } from '@aibrains/shared-types'
import type { Candidate } from '../../../../lib/add-students'
import { AddStudentsWorkspace } from '../AddStudentsWorkspace'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const navigate = vi.fn()
const enroll = vi.fn()
const backendPending = vi.fn()
const toastSuccess = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() } }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }),
}))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  enrollStudentInSection: (...a: unknown[]) => enroll(...a),
}))

const c = (id: string, name: string, over: Partial<Candidate> = {}): Candidate => ({ studentId: id, name, number: `DPPSW-2026-${id}`, grade: 'ECD', group: 'ready', ...over })
let candidates: Candidate[] = []
let hereCount = 26
vi.mock('../useAddStudentsData', () => ({
  useAddStudentsData: () => ({
    candidates,
    courseGrades: ['ECD'],
    hereCount,
    periodName: (id?: string) => (id === 'p2' ? 'Period 2' : ''),
    isLoading: false,
  }),
}))

const section = {
  sectionId: 'sec-1',
  schoolId: SCHOOL,
  academicYearId: 'y-2083',
  courseId: 'c-ecd',
  courseName: 'World Around Us',
  sectionNumber: 'ECD A',
  maxEnrollment: 30,
  currentEnrollment: 26,
} as SectionResponseDto

function renderWorkspace() {
  const onDone = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AddStudentsWorkspace section={section} schoolId={SCHOOL} onDone={onDone} />
    </QueryClientProvider>,
  )
  return { onDone }
}

const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(`^Select ${name}`) })

describe('AddStudentsWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hereCount = 26
    candidates = [
      c('00301', 'Pratima Rai'),
      c('00302', 'Sujal Thapa'),
      c('00305', 'Anisha Magar'),
      c('00309', 'Nischal Karki'),
      c('00311', 'Kabita Tamang'),
      c('00401', 'Sabina Tamang', { group: 'check', reason: 'sameCourse', place: { sectionId: 'ecd-b', label: 'UKG Section B', teacherName: 'Sita Rai' } }),
      c('00402', 'Rohan Shrestha', { group: 'check', reason: 'busy', place: { sectionId: 'rhymes', label: 'Rhymes and Play', periodId: 'p2' } }),
      c('00501', 'Kiran Lama', { group: 'cant', reason: 'pending' }),
      c('00502', 'Mina Gurung', { group: 'cant', reason: 'withdrawn' }),
    ]
  })

  it('groups who can join, who needs a check and who cannot, each with the reason', () => {
    renderWorkspace()
    expect(screen.getByRole('heading', { name: 'Add students' })).toHaveFocus()
    expect(screen.getByText('ECD students with a place at the school this year can join. Anyone else is listed with the reason.')).toBeInTheDocument()
    const ready = screen.getByRole('region', { name: 'Can join' })
    expect(within(ready).getAllByRole('checkbox')).toHaveLength(5)
    const check = screen.getByRole('region', { name: 'Check first' })
    expect(within(check).queryAllByRole('checkbox')).toHaveLength(0)
    expect(within(check).getByText('Already in UKG Section B with Sita Rai. The course is taken once, so this is a move.')).toBeInTheDocument()
    expect(within(check).getByText('Busy then: Rhymes and Play meets at Period 2')).toBeInTheDocument()
    expect(within(check).getByRole('button', { name: "See Rohan Shrestha's classrooms" })).toBeInTheDocument()
    const cant = screen.getByRole('region', { name: "Can't join" })
    expect(within(cant).getByText('Admission pending: finish enrollment first')).toBeInTheDocument()
    expect(within(cant).getByText('Withdrawn from the school')).toBeInTheDocument()
    expect(within(cant).getAllByRole('button')).toHaveLength(1)
    expect(within(cant).getByRole('button', { name: "Open Kiran Lama's profile" })).toBeInTheDocument()
    expect(screen.getByText('Not finding someone? Only ECD students can join this course.')).toBeInTheDocument()
  })

  it('stops ticking at the free seats and says the classroom is full', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    expect(screen.getByRole('button', { name: 'Select the first 4 (seats left)' })).toBeInTheDocument()
    for (const name of ['Pratima Rai', 'Sujal Thapa', 'Anisha Magar', 'Nischal Karki']) await user.click(box(name))
    expect(box('Kabita Tamang')).toBeDisabled()
    expect(box('Kabita Tamang')).toHaveAccessibleDescription('Classroom full')
    expect(screen.getByText('Classroom full: raise the capacity in Edit classroom.')).toBeInTheDocument()
    expect(screen.getByText('30')).toBeInTheDocument()
    expect(screen.getByText('0 seats left')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument()
  })

  it('selects all who fit and lists them under Joining', async () => {
    hereCount = 10
    const user = userEvent.setup()
    renderWorkspace()
    await user.click(screen.getByRole('button', { name: 'Select all 5' }))
    expect(screen.getByRole('button', { name: 'Add 5 students' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Take Sujal Thapa off the list' }))
    expect(box('Sujal Thapa')).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Add 4 students' })).toBeInTheDocument()
  })

  it('enrolls one by one and, after a partial failure, keeps who could not join with the reason', async () => {
    enroll.mockImplementation(async (_s: string, _school: string, id: string) => {
      if (id === '00302') {
        throw new AxiosError('Bad', 'ERR_BAD_REQUEST', undefined, undefined, { status: 400, data: { message: 'No 2083 enrollment' } } as AxiosResponse)
      }
    })
    const user = userEvent.setup()
    const { onDone } = renderWorkspace()
    expect(screen.getByRole('button', { name: 'Pick students to add' })).toBeDisabled()
    await user.click(box('Pratima Rai'))
    await user.click(box('Sujal Thapa'))
    await user.click(screen.getByRole('button', { name: 'Add 2 students' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Joined: 1. Couldn't join: 1. The reason is beside each name."))
    expect(enroll).toHaveBeenCalledWith('sec-1', SCHOOL, '00301')
    expect(enroll).toHaveBeenCalledWith('sec-1', SCHOOL, '00302')
    expect(box('Sujal Thapa')).toBeChecked()
    expect(box('Pratima Rai')).not.toBeChecked()
    expect(box('Sujal Thapa')).toHaveAccessibleDescription('No 2083 enrollment')
    expect(onDone).not.toHaveBeenCalled()
  })

  it('goes back to the roster with one summary when everyone joins', async () => {
    enroll.mockResolvedValue(undefined)
    const user = userEvent.setup()
    const { onDone } = renderWorkspace()
    await user.click(box('Pratima Rai'))
    await user.click(screen.getByRole('button', { name: 'Add 1 student' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(toastSuccess).toHaveBeenCalledWith('1 student joined')
  })

  it('waits on the backend to move a student from another classroom of the course', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    await user.click(screen.getByRole('button', { name: 'Move Sabina Tamang here' }))
    expect(screen.getByRole('button', { name: 'Move Sabina Tamang here' })).toHaveAccessibleDescription('Already in UKG Section B with Sita Rai. The course is taken once, so this is a move.')
    expect(backendPending).toHaveBeenCalledWith('Move between classrooms', ['POST /academics/sections/:id/students/:studentId/move'], { everyClick: true })
  })

  it('searches every group, and goes back to people', async () => {
    const user = userEvent.setup()
    const { onDone } = renderWorkspace()
    await user.type(screen.getByRole('searchbox', { name: 'Search students' }), 'tamang')
    expect(within(screen.getByRole('region', { name: 'Can join' })).getAllByRole('checkbox')).toHaveLength(1)
    expect(screen.getByText('Sabina Tamang')).toBeInTheDocument()
    expect(screen.queryByText('Kiran Lama')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Back to people' }))
    expect(onDone).toHaveBeenCalled()
  })
})
