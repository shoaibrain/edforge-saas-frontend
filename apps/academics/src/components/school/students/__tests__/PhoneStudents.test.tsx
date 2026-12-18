/// <reference types="@testing-library/jest-dom" />
/**
 * Students on a phone: one server-paged list grouped by grade, and the one
 * data view (#756 §6.5, P4): the toolbar, the Class and Status filters in the
 * sheet with a live count from one debounced total request, chips, and the
 * honest filtered-empty state.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { getPageActions } from '@edforge/config/phone-chrome'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { PhoneStudents } from '../PhoneStudents'

let search: Record<string, unknown> = {}
let enabledGradeLevels: string[] | undefined
let profileLoading = false
const navigate = vi.fn()
const useStudents = vi.fn()
const useStudentTotal = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search,
  useRouter: () => ({
    buildLocation: (o: { params?: { studentId?: string }; search?: { tab?: string } }) => ({
      publicHref: o.params?.studentId ? `/academics/students/${o.params.studentId}` : `/academics/students?tab=${o.search?.tab}`,
    }),
  }),
}))
// A school lead: a teacher's own classes are TeacherStudents.test.tsx.
vi.mock('@edforge/abac', async () => ({ ...(await vi.importActual<object>('@edforge/abac')), useResourcePermissions: () => ({ create: true }), useIsSchoolLead: () => true }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolEnabledGradeOptions: () => ({ options: [{ value: '5', label: '5' }, { value: '6', label: '6' }], isLoading: false }) }))
vi.mock('../../../../hooks/useSchool', () => ({ useSchoolProfile: () => (profileLoading ? { data: undefined, isLoading: true } : { data: { enabledGradeLevels }, isLoading: false }) }))
vi.mock('../../../../hooks/useStudents', () => ({
  useStudents: (o: unknown) => useStudents(o),
  useStudentTotal: (...a: unknown[]) => useStudentTotal(...a),
}))
vi.mock('../../../../hooks/useFamily', () => ({
  useCanListFamilies: () => true,
  useFamilies: () => ({ data: { items: Array.from({ length: 4 }, (_, i) => ({ id: `f${i}` })), hasMore: false }, isError: false }),
}))

const student = (id: string, first: string, grade: string) => ({ studentId: id, firstName: first, lastName: 'Rai', currentGradeLevel: grade, studentNumber: `00${id}`, status: 'active' })
const page = (items: ReturnType<typeof student>[], total = items.length) => ({
  isLoading: false,
  isError: false,
  hasNextPage: total > items.length,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
  refetch: vi.fn(),
  data: { pages: [{ items, total }] },
})
/** The search a navigate call wrote, from the page's current search. */
const wrote = (call = navigate.mock.calls.at(-1)) => (call?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search(search)

describe('Students on a phone', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    search = {}
    enabledGradeLevels = undefined
    profileLoading = false
    useStudents.mockReturnValue(page([student('1', 'Asha', '5'), student('2', 'Bina', '5'), student('3', 'Chandra', '6')], 42))
    // Waiting enrolments: 3. A draft of Grade 6: 7.
    useStudentTotal.mockImplementation((_school: string, f: { status?: string; gradeLevel?: string }) => ({
      data: f.status === 'pending' ? 3 : f.gradeLevel === '6' ? 7 : undefined,
      isFetching: false,
    }))
  })
  afterEach(() => resetViewport())

  it('asks for one page of 25 and groups rows by grade: initials, name, grade and number', () => {
    render(<PhoneStudents />)
    expect(useStudents).toHaveBeenCalledWith(expect.objectContaining({ limit: 25, sort: 'grade', filters: { status: 'active' } }))
    // What the server counted: active students, not the overview's "enrolled this year" (#777 QA 6a).
    expect(screen.getByText('42 active students')).toBeInTheDocument()
    const five = screen.getByRole('region', { name: 'Grade 5' })
    expect(within(five).getByText('Asha Rai')).toBeInTheDocument()
    expect(five.querySelector('[data-initials="BR"]')).toHaveAttribute('aria-hidden', 'true')
    expect(within(five).getByText('Grade 5 · No. 001')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Chandra Rai/ })).toHaveAttribute('href', '/academics/students/3')
    expect(screen.getByRole('button', { name: 'Show 25 more' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('hands Admit to the top bar as its one filled button, in a short word (FS-7, kit .pact)', () => {
    render(<PhoneStudents />)
    const [action] = getPageActions()?.actions ?? []
    expect(action).toMatchObject({ label: 'Admit student', short: 'Admit', kind: 'filled' })
    action.onPress()
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/students/new' }))
  })

  it('opens Families and Enrollments from a Records group above the list', () => {
    render(<PhoneStudents />)
    const records = screen.getByRole('region', { name: 'Records' })
    expect(within(records).getByRole('link', { name: /Families/ })).toHaveAttribute('href', '/academics/students?tab=families')
    expect(within(records).getByText('4')).toBeInTheDocument()
    expect(within(records).getByRole('link', { name: /Enrollments/ })).toHaveAttribute('href', '/academics/students?tab=enrollments')
    expect(within(records).getByText('3 waiting')).toBeInTheDocument()
  })

  it('writes its counts and grades in Nepali digits in Nepali, whatever digits the browser gives the locale (#777 QA 5)', async () => {
    // The QA phone's number data wrote Latin digits for ne-NP: so must this one.
    const RealNumberFormat = Intl.NumberFormat
    const latin = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (locale?: string | string[], options?: Intl.NumberFormatOptions) {
      return new RealNumberFormat(String(locale).startsWith('ne') ? 'en-US' : locale, options)
    } as never)
    const pupil = (id: string, grade: string) => ({ studentId: id, firstName: 'Pupil', lastName: id, currentGradeLevel: grade, status: 'active' })
    useStudents.mockReturnValue(page([pupil('A', '5'), pupil('B', '6')] as never, 276))
    const i18n = initI18n()
    await i18n.changeLanguage('ne')
    try {
      render(<PhoneStudents />)
      const records = screen.getByRole('region', { name: 'अभिलेख' })
      expect(within(records).getByText('४')).toBeInTheDocument()
      expect(within(records).getByText('३ पर्खिँदै')).toBeInTheDocument()
      expect(screen.getByText('२७६ सक्रिय विद्यार्थी')).toBeInTheDocument()
      // The kit's phone pager says how many of the 276 show, in the same digits (S8-02).
      expect(screen.getAllByText(/२७६/)).toHaveLength(2)
      expect(screen.getByRole('region', { name: 'कक्षा ५' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'थप २५ देखाउनुहोस्' })).toBeInTheDocument()
      expect(document.body.textContent).not.toMatch(/[0-9]/)
    } finally {
      latin.mockRestore()
      await i18n.changeLanguage('en')
    }
  })

  it('says which students its total counts, as Status asks for them (#777 QA 6a)', () => {
    search = { filters: 'status:suspended' }
    const { unmount } = render(<PhoneStudents />)
    expect(screen.getByText('42 suspended students')).toBeInTheDocument()
    unmount()
    search = { filters: 'status:all' }
    render(<PhoneStudents />)
    expect(screen.getByText('42 students')).toBeInTheDocument()
  })

  it('searches on the server from two letters, under "Search students"', () => {
    search = { q: 'as' }
    render(<PhoneStudents />)
    expect(screen.getByPlaceholderText('Search students')).toBeInTheDocument()
    expect(useStudents).toHaveBeenCalledWith(expect.objectContaining({ filters: { searchTerm: 'as', status: 'active' } }))
  })

  it('counts a draft with one debounced total request, and applies once', async () => {
    const user = userEvent.setup()
    render(<PhoneStudents />)
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    // The applied value is the list itself: its total, no extra request.
    expect(within(sheet).getByRole('button', { name: 'Show 42 results' })).toBeInTheDocument()
    expect(useStudentTotal).not.toHaveBeenCalledWith('school-1', expect.anything(), { enabled: true })
    await user.click(within(sheet).getByRole('radio', { name: 'Grade 6' }))
    expect(within(sheet).getByRole('button', { name: 'Apply' })).toBeInTheDocument()
    expect(await within(sheet).findByRole('button', { name: 'Show 7 results' }, { timeout: 2000 })).toBeInTheDocument()
    expect(useStudentTotal).toHaveBeenCalledWith('school-1', { gradeLevel: '6', status: 'active' }, { enabled: true })
    expect(navigate).not.toHaveBeenCalled()
    await user.click(within(sheet).getByRole('button', { name: 'Show 7 results' }))
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(wrote()).toEqual({ filters: 'class:6', status: undefined })
  })

  it('runs an applied class on the server, shows it as a chip, and the chip takes it off', async () => {
    search = { filters: 'class:6' }
    const user = userEvent.setup()
    render(<PhoneStudents />)
    expect(useStudents).toHaveBeenCalledWith(expect.objectContaining({ filters: { gradeLevel: '6', status: 'active' } }))
    expect(screen.getByRole('button', { name: 'Filters, 1 on' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove filter Grade 6' }))
    expect(wrote()).toEqual({ filters: undefined, status: undefined })
  })

  it('finds suspended students: Status runs on the server, an old ?status= link lands on it, and Active has no chip', async () => {
    search = { status: 'suspended' }
    const user = userEvent.setup()
    render(<PhoneStudents />)
    expect(useStudents).toHaveBeenLastCalledWith(expect.objectContaining({ filters: { status: 'suspended' } }))
    await user.click(screen.getByRole('button', { name: 'Remove filter Suspended' }))
    // Back to the default, and the old parameter goes with it.
    expect(wrote()).toEqual({ filters: undefined, status: undefined })
    await user.click(screen.getByRole('button', { name: /^Filters/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('radiogroup', { name: 'Status' })).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Suspended', 'All'])
  })

  it('All lists every student: no status is sent', () => {
    search = { filters: 'status:all' }
    render(<PhoneStudents />)
    expect(useStudents).toHaveBeenLastCalledWith(expect.objectContaining({ filters: {} }))
    expect(screen.getByRole('button', { name: 'Remove filter All' })).toBeInTheDocument()
  })

  it('holds the list until the grades are known when the link names a class, so it never reads every student first', () => {
    search = { filters: 'class:6' }
    profileLoading = true
    const { rerender } = render(<PhoneStudents />)
    expect(useStudents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }))
    profileLoading = false
    rerender(<PhoneStudents />)
    expect(useStudents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, filters: { gradeLevel: '6', status: 'active' } }))
  })

  it('opening the sheet on an applied class asks for no other total', async () => {
    search = { filters: 'class:6' }
    const user = userEvent.setup()
    render(<PhoneStudents />)
    await user.click(screen.getByRole('button', { name: 'Filters, 1 on' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(within(sheet).getByRole('button', { name: 'Show 42 results' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 400))
    expect(useStudentTotal).not.toHaveBeenCalledWith('school-1', expect.anything(), { enabled: true })
  })

  it('says so when the filters leave nothing, and Clear filters clears the search too', async () => {
    search = { q: 'zz', filters: 'class:6' }
    useStudents.mockReturnValue(page([]))
    const user = userEvent.setup()
    render(<PhoneStudents />)
    expect(screen.getByText('No students match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(wrote()).toEqual({ q: undefined, filters: undefined, status: undefined })
  })

  it('an empty school is not a filtered list', () => {
    useStudents.mockReturnValue(page([]))
    render(<PhoneStudents />)
    expect(screen.getByText('No students here yet')).toBeInTheDocument()
    expect(screen.queryByText('No students match these filters')).not.toBeInTheDocument()
  })

  it('offers only the grades the school runs, its own codes included, one at a time', async () => {
    enabledGradeLevels = ['NUR', 'LKG', '1']
    const user = userEvent.setup()
    render(<PhoneStudents />)
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    const grades = within(within(sheet).getByRole('radiogroup', { name: 'Class' })).getAllByRole('radio')
    expect(grades).toHaveLength(3)
    expect(within(sheet).queryByRole('radio', { name: 'Grade 6' })).not.toBeInTheDocument()
  })
})
