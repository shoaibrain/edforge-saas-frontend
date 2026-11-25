/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { RosterWorkspace } from '../RosterWorkspace'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const apiGetRaw = vi.fn()
const toastError = vi.fn()
const saved: Array<{ name: string; type: string }> = []

vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }),
}))
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: { get: (...a: unknown[]) => apiGetRaw(...a) }, apiGet: vi.fn(), apiPost: vi.fn() }))
vi.mock('../../../../lib/download', () => ({
  saveFile: (blob: Blob, name: string) => saved.push({ name, type: blob.type }),
}))
vi.mock('../../../../hooks/useSections', async () => ({
  ...(await vi.importActual<object>('../../../../hooks/useSections')),
  useSectionRoster: () => ({
    data: {
      students: [
        { studentId: 's1', studentName: 'Sujal Thapa', studentNumber: 'DPPSW-2026-00302', currentGradeLevel: 'ECD', enrolledAt: '2026-05-12' },
        { studentId: 's2', studentName: 'Anisha Magar', studentNumber: 'DPPSW-2026-00010', currentGradeLevel: '1', enrolledAt: '2026-05-12' },
        { studentId: 's3', studentName: 'Pratima Rai', studentNumber: 'DPPSW-2026-00301', currentGradeLevel: 'ECD', enrolledAt: '2026-05-12' },
      ],
    },
    isLoading: false,
  }),
}))
vi.mock('../../../../hooks/useSchool', () => ({
  useSchoolProfile: () => ({ data: { name: 'Scoggins Middle School', schoolCode: 'SMS', emisSchoolCode: '410010001' } }),
  useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true }] }),
}))

const section = {
  sectionId: 'sec-1',
  schoolId: SCHOOL,
  academicYearId: 'y-2083',
  courseId: 'c-ecd',
  courseName: 'ECD program',
  courseCode: 'TOD001',
  sectionNumber: 'UKG Section A',
  sectionName: 'World Around US',
  primaryTeacherName: 'John Smith',
  maxEnrollment: 30,
  currentEnrollment: 3,
} as SectionResponseDto

function renderRoster(selectedIds: string[] = []) {
  const onDone = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RosterWorkspace section={section} schoolId={SCHOOL} selectedIds={selectedIds} onDone={onDone} />
    </QueryClientProvider>,
  )
  const preview = screen.getByRole('img', { name: 'Preview of the class list PDF, first page' })
  return { onDone, preview }
}

const names = (preview: HTMLElement) => within(preview).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[1].textContent)

describe('RosterWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    saved.length = 0
  })

  it('previews the class list on the letterhead, with no phone numbers', () => {
    const { preview } = renderRoster()
    expect(screen.getByRole('heading', { name: 'Roster PDF' })).toHaveFocus()
    expect(within(preview).getByText('Scoggins Middle School')).toBeInTheDocument()
    expect(within(preview).getByText('School code SMS · EMIS 410010001')).toBeInTheDocument()
    expect(within(preview).getByText('Class list · World Around US')).toBeInTheDocument()
    expect(within(preview).getByText('UKG Section A · ECD program (TOD001) · Academic year 2083 · Teacher: John Smith · 3 students')).toBeInTheDocument()
    expect(within(preview).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['No.', 'Student', 'Student ID', 'Grade'])
    expect(names(preview)).toEqual(['Anisha Magar', 'Pratima Rai', 'Sujal Thapa'])
    expect(within(preview).getByText(/^Printed .+2083$/)).toBeInTheDocument()
    expect(within(preview).queryByText(/phone/i)).toBeNull()
    expect(screen.getByText(/^World-Around-US_class-list_2083-\d\d-\d\d\.pdf$/)).toBeInTheDocument()
  })

  it('follows the column and student choices, and prints dates as the school does', async () => {
    const user = userEvent.setup()
    const { preview } = renderRoster(['s1', 's3'])
    expect(screen.getByRole('radio', { name: /Only the 2 selected/ })).toBeChecked()
    expect(names(preview)).toEqual(['Pratima Rai', 'Sujal Thapa'])
    await user.click(screen.getByRole('radio', { name: /All 3/ }))
    expect(names(preview)).toHaveLength(3)
    await user.click(screen.getByRole('checkbox', { name: 'Student ID' }))
    expect(within(preview).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['No.', 'Student', 'Grade'])
    expect(within(preview).getByText(/^Printed /).textContent).toMatch(/2083/)
    expect(screen.queryByRole('checkbox', { name: /Bikram Sambat/ })).toBeNull()
  })

  it('can only print the selected students when some are selected', () => {
    renderRoster()
    expect(screen.queryByText(/optional/)).toBeNull()
    expect(screen.getByRole('radio', { name: /Only the 0 selected/ })).toBeDisabled()
    expect(screen.getByRole('radio', { name: /All 3/ })).toBeChecked()
  })

  it('downloads the server’s PDF with the chosen columns, order and students', async () => {
    apiGetRaw.mockResolvedValue({ data: new Blob(['%PDF'], { type: 'application/pdf' }) })
    const user = userEvent.setup()
    const { onDone } = renderRoster(['s1', 's3'])
    await user.click(screen.getByRole('checkbox', { name: 'Grade' }))
    await user.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(apiGetRaw).toHaveBeenCalledWith('/academics/sections/sec-1/roster.pdf', {
      params: {
        schoolId: SCHOOL,
        include: 'studentId',
        order: 'name',
        students: 's3,s1',
        printedOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      },
      responseType: 'blob',
      headers: { Accept: 'application/pdf' },
    })
    expect(saved[0]).toEqual({ name: expect.stringMatching(/^World-Around-US_class-list_2083-\d\d-\d\d\.pdf$/), type: 'application/pdf' })
    await user.click(screen.getByRole('button', { name: 'Back to people' }))
    expect(onDone).toHaveBeenCalled()
  })

  it('says in plain words why the PDF could not be made (403 SECTION_OUT_OF_SCOPE)', async () => {
    const body = new Blob([JSON.stringify({ statusCode: 403, code: 'SECTION_OUT_OF_SCOPE', message: 'You do not have access to this classroom' })])
    apiGetRaw.mockRejectedValue({ message: 'Request failed', response: { status: 403, data: body } })
    const user = userEvent.setup()
    renderRoster()
    await user.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('You can print class lists only for the classrooms you teach or manage.'))
    expect(saved).toHaveLength(0)
  })
})
