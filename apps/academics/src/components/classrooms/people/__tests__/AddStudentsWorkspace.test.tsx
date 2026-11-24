/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import type { SectionResponseDto } from '@aibrains/shared-types'
import type { SectionEligibleStudent } from '../../../../types/wave1'
import { AddStudentsWorkspace } from '../AddStudentsWorkspace'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const navigate = vi.fn()
const toastSuccess = vi.fn()
const apiGet = vi.fn()
const apiPost = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() } }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }),
}))
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

const st = (id: string, name: string, over: Partial<SectionEligibleStudent> = {}): SectionEligibleStudent => ({
  studentId: id,
  studentName: name,
  studentNumber: `DPPSW-2026-${id}`,
  currentGradeLevel: 'ECD',
  enrollmentStatus: 'enrolled',
  eligible: true,
  ...over,
})
let eligible: SectionEligibleStudent[] = []
let enrolledHere = 26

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

const otherClassrooms = [
  { sectionId: 'ecd-b', courseId: 'c-ecd', academicYearId: 'y-2083', sectionNumber: 'UKG Section B', sectionName: 'UKG Section B', primaryTeacherId: 't2', primaryTeacherName: 'Sita Rai', isActive: true },
  { sectionId: 'rhymes', courseId: 'c-rhymes', academicYearId: 'y-2083', sectionNumber: 'Rhymes and Play', sectionName: 'Rhymes and Play', primaryTeacherId: 't3', isActive: true },
]

function reads() {
  apiGet.mockImplementation((url: string) => {
    if (url === '/academics/sections/sec-1/eligible-students')
      return Promise.resolve({ sectionId: 'sec-1', courseGrades: ['ECD'], items: eligible, total: eligible.length })
    if (url === '/academics/sections/sec-1/students')
      return Promise.resolve({ sectionId: 'sec-1', students: Array.from({ length: enrolledHere }, (_, i) => ({ studentId: `here-${i}` })), totalCount: enrolledHere })
    if (url === '/academics/sections') return Promise.resolve({ items: otherClassrooms, hasMore: false })
    if (url === `/schools/${SCHOOL}/class-periods`) return Promise.resolve({ items: [{ periodId: 'p2', classPeriodName: 'Period 2' }] })
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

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
const loaded = () => screen.findByRole('region', { name: 'Can join' })
const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, ...data } } as AxiosResponse)

describe('AddStudentsWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    enrolledHere = 26
    eligible = [
      st('00301', 'Pratima Rai'),
      st('00302', 'Sujal Thapa'),
      st('00305', 'Anisha Magar'),
      st('00309', 'Nischal Karki'),
      st('00311', 'Kabita Tamang'),
      st('00401', 'Sabina Tamang', { eligible: false, reason: 'SECTION_COURSE_ALREADY_TAKEN', meta: { sectionId: 'ecd-b' } }),
      st('00402', 'Rohan Shrestha', { eligible: false, reason: 'SECTION_STUDENT_CLASH', meta: { sectionId: 'rhymes', dayOfWeek: 1, classPeriodId: 'p2' } }),
      st('00501', 'Kiran Lama', { eligible: false, reason: 'STUDENT_NOT_ENROLLED_FOR_YEAR', enrollmentStatus: 'pending' }),
      st('00502', 'Mina Gurung', { eligible: false, reason: 'STUDENT_NOT_ENROLLED_FOR_YEAR', enrollmentStatus: 'withdrawn' }),
    ]
    reads()
  })

  it('offers only the students the server says can join, and gives the reason for the rest', async () => {
    renderWorkspace()
    expect(screen.getByRole('heading', { name: 'Add students' })).toHaveFocus()
    const ready = await loaded()
    expect(apiGet).toHaveBeenCalledWith('/academics/sections/sec-1/eligible-students', { schoolId: SCHOOL })
    expect(screen.getByText('ECD students with a place at the school this year can join. Anyone else is listed with the reason.')).toBeInTheDocument()
    expect(within(ready).getAllByRole('checkbox')).toHaveLength(5)
    const check = screen.getByRole('region', { name: 'Check first' })
    expect(within(check).queryAllByRole('checkbox')).toHaveLength(0)
    expect(within(check).getByText('Already in UKG Section B with Sita Rai. The course is taken once, so this is a move.')).toBeInTheDocument()
    expect(within(check).getByText('Busy then: Rhymes and Play meets at Period 2')).toBeInTheDocument()
    expect(within(check).getByRole('button', { name: "See Rohan Shrestha's classrooms" })).toBeInTheDocument()
    const cant = screen.getByRole('region', { name: "Can't join" })
    expect(within(cant).getByText('Not enrolled at the school for this year')).toBeInTheDocument()
    expect(within(cant).getByText('Withdrawn from the school')).toBeInTheDocument()
    expect(within(cant).getAllByRole('button')).toHaveLength(1)
    expect(within(cant).getByRole('button', { name: "Open Kiran Lama's profile" })).toBeInTheDocument()
    expect(screen.getByText('Not finding someone? Only ECD students can join this course.')).toBeInTheDocument()
  })

  it('says when the list could not load, and tries again', async () => {
    apiGet.mockImplementation((url: string) =>
      url.endsWith('/eligible-students') ? Promise.reject(envelope(500, { message: 'boom' })) : Promise.resolve({ items: [], students: [], hasMore: false }),
    )
    const user = userEvent.setup()
    renderWorkspace()
    expect(await screen.findByText('Couldn’t load who can join')).toBeInTheDocument()
    reads()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await loaded()).toBeInTheDocument()
  })

  it('stops ticking at the free seats and says the classroom is full', async () => {
    const user = userEvent.setup()
    renderWorkspace()
    await loaded()
    expect(screen.getByRole('button', { name: 'Select the first 4 (seats left)' })).toBeInTheDocument()
    for (const name of ['Pratima Rai', 'Sujal Thapa', 'Anisha Magar', 'Nischal Karki']) await user.click(box(name))
    expect(box('Kabita Tamang')).toBeDisabled()
    expect(box('Kabita Tamang')).toHaveAccessibleDescription('Classroom full')
    expect(screen.getByText('Classroom full: raise the capacity in Edit classroom.')).toBeInTheDocument()
    expect(screen.getByText('0 seats left')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument()
  })

  it('enrolls in one batch and, after a partial refusal, keeps who could not join with the reason', async () => {
    apiPost.mockResolvedValue({
      results: [
        { studentId: '00301', status: 'enrolled' },
        { studentId: '00302', status: 'refused', code: 'SECTION_STUDENT_CLASH', message: 'Clash' },
      ],
    })
    const user = userEvent.setup()
    const { onDone } = renderWorkspace()
    await loaded()
    expect(screen.getByRole('button', { name: 'Pick students to add' })).toBeDisabled()
    await user.click(box('Pratima Rai'))
    await user.click(box('Sujal Thapa'))
    await user.click(screen.getByRole('button', { name: 'Add 2 students' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Joined: 1. Couldn't join: 1. The reason is beside each name."))
    expect(apiPost).toHaveBeenCalledTimes(1)
    expect(apiPost).toHaveBeenCalledWith(`/academics/sections/sec-1/students/batch?schoolId=${SCHOOL}`, { studentIds: ['00301', '00302'] })
    expect(box('Sujal Thapa')).toHaveAccessibleDescription('Busy then: another of their classrooms meets at the same time.')
    expect(onDone).not.toHaveBeenCalled()
  })

  it('counts a student already here as joined and goes back with one summary', async () => {
    apiPost.mockResolvedValue({ results: [{ studentId: '00301', status: 'refused', code: 'SECTION_STUDENT_ALREADY_ENROLLED', message: 'Already' }] })
    const user = userEvent.setup()
    const { onDone } = renderWorkspace()
    await loaded()
    await user.click(box('Pratima Rai'))
    await user.click(screen.getByRole('button', { name: 'Add 1 student' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(toastSuccess).toHaveBeenCalledWith('1 student joined')
  })

  it('says why nobody joined when the classroom itself refuses (409 SECTION_CLOSED)', async () => {
    apiPost.mockRejectedValue(envelope(409, { code: 'SECTION_CLOSED', message: 'Section is closed', meta: { sectionId: 'sec-1' } }))
    const user = userEvent.setup()
    renderWorkspace()
    await loaded()
    await user.click(box('Pratima Rai'))
    await user.click(screen.getByRole('button', { name: 'Add 1 student' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This classroom is closed, so no one can join it.')
  })

  it('moves a student from another classroom of the course after a confirm', async () => {
    apiPost.mockResolvedValue({ studentId: '00401', fromSectionId: 'ecd-b', toSectionId: 'sec-1', effectiveDate: '2026-11-24' })
    const user = userEvent.setup()
    renderWorkspace()
    await loaded()
    const move = screen.getByRole('button', { name: 'Move Sabina Tamang here' })
    expect(move).toHaveAccessibleDescription('Already in UKG Section B with Sita Rai. The course is taken once, so this is a move.')
    await user.click(move)
    expect(await screen.findByText('Move Sabina Tamang here?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Move here' }))
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/academics/sections/ecd-b/students/00401/move?schoolId=${SCHOOL}`, { toSectionId: 'sec-1' }),
    )
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Sabina Tamang moved here from UKG Section B'))
  })

  it('shows a refused move beside the student (409 SECTION_STUDENT_CLASH)', async () => {
    apiPost.mockRejectedValue(
      envelope(409, { code: 'SECTION_STUDENT_CLASH', message: 'Clash', meta: { sectionId: 'rhymes', dayOfWeek: 1, classPeriodId: 'p2' } }),
    )
    const user = userEvent.setup()
    renderWorkspace()
    await loaded()
    await user.click(screen.getByRole('button', { name: 'Move Sabina Tamang here' }))
    await user.click(await screen.findByRole('button', { name: 'Move here' }))
    expect(await screen.findByText('Busy then: Rhymes and Play meets at the same time.')).toBeInTheDocument()
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('searches every group, and goes back to people', async () => {
    const user = userEvent.setup()
    const { onDone } = renderWorkspace()
    await loaded()
    await user.type(screen.getByRole('searchbox', { name: 'Search students' }), 'tamang')
    expect(within(screen.getByRole('region', { name: 'Can join' })).getAllByRole('checkbox')).toHaveLength(1)
    expect(screen.getByText('Sabina Tamang')).toBeInTheDocument()
    expect(screen.queryByText('Kiran Lama')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Back to people' }))
    expect(onDone).toHaveBeenCalled()
  })
})
