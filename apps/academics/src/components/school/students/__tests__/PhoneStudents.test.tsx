/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PhoneStudents } from '../PhoneStudents'

let search: Record<string, unknown> = {}
let enabledGradeLevels: string[] | undefined
const navigate = vi.fn()
const useStudents = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  useRouter: () => ({
    buildLocation: (o: { params?: { studentId?: string }; search?: { tab?: string } }) => ({
      publicHref: o.params?.studentId ? `/academics/students/${o.params.studentId}` : `/academics/students?tab=${o.search?.tab}`,
    }),
  }),
}))
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useResourcePermissions: () => ({ create: true }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useGradeOptions', () => ({ useSchoolEnabledGradeOptions: () => ({ options: [{ value: '5', label: '5' }, { value: '6', label: '6' }], isLoading: false }) }))
vi.mock('../../../../hooks/useSchool', () => ({ useSchoolProfile: () => ({ data: { enabledGradeLevels } }) }))
vi.mock('../../../../hooks/useStudents', () => ({ useStudents: (o: unknown) => useStudents(o), useStudentTotal: () => ({ data: 3 }) }))
vi.mock('../../../../hooks/useFamily', () => ({
  useCanListFamilies: () => true,
  useFamilies: () => ({ data: { items: Array.from({ length: 4 }, (_, i) => ({ id: `f${i}` })), hasMore: false }, isError: false }),
}))

const student = (id: string, first: string, grade: string, status = 'active') => ({ studentId: id, firstName: first, lastName: 'Rai', currentGradeLevel: grade, studentNumber: `00${id}`, status })

describe('Students on a phone', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search = {}
    enabledGradeLevels = undefined
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('max-width: 767px'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    useStudents.mockReturnValue({
      isLoading: false,
      isError: false,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      refetch: vi.fn(),
      data: { pages: [{ items: [student('1', 'Asha', '5'), student('2', 'Bina', '5', 'pending'), student('3', 'Chandra', '6')], total: 42 }] },
    })
  })

  it('asks for one page of 25 and groups rows by grade, three fields at most', () => {
    render(<PhoneStudents />)
    expect(useStudents).toHaveBeenCalledWith(expect.objectContaining({ limit: 25, sort: 'grade', filters: { status: 'active' } }))
    expect(screen.getByText('42 students')).toBeInTheDocument()
    const five = screen.getByRole('region', { name: 'Grade 5' })
    expect(within(five).getByText('Asha Rai')).toBeInTheDocument()
    expect(within(five).getByText('Grade 5 · No. 001')).toBeInTheDocument()
    expect(within(five).getByText('Pending')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Chandra Rai/ })).toHaveAttribute('href', '/academics/students/3')
    expect(screen.getByRole('button', { name: 'Show 25 more' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('opens Families and Enrollments from a Records group above the list', () => {
    render(<PhoneStudents />)
    const records = screen.getByRole('region', { name: 'Records' })
    expect(within(records).getByRole('link', { name: /Families/ })).toHaveAttribute('href', '/academics/students?tab=families')
    expect(within(records).getByText('4')).toBeInTheDocument()
    expect(within(records).getByRole('link', { name: /Enrollments/ })).toHaveAttribute('href', '/academics/students?tab=enrollments')
    expect(within(records).getByText('3 waiting')).toBeInTheDocument()
  })

  it('filters in one sheet and applies once', async () => {
    const user = userEvent.setup()
    render(<PhoneStudents />)
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    await user.click(within(sheet).getByRole('radio', { name: 'Grade 6' }))
    expect(navigate).not.toHaveBeenCalled()
    await user.click(within(sheet).getByRole('button', { name: 'Apply' }))
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('offers only the grades the school runs, its own codes included', async () => {
    enabledGradeLevels = ['NUR', 'LKG', '1']
    const user = userEvent.setup()
    render(<PhoneStudents />)
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    const grades = within(within(sheet).getByRole('radiogroup', { name: 'Grade' })).getAllByRole('radio')
    expect(grades).toHaveLength(4)
    expect(within(sheet).queryByRole('radio', { name: 'Grade 6' })).not.toBeInTheDocument()
  })
})
