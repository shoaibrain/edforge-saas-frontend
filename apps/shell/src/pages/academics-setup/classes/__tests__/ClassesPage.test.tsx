/**
 * Grades and classes (/academics/setup/classes, SET-B4), mocked at the
 * service boundary: grades by stage with shifts, classrooms and students,
 * what to check, the grade form's writes (the name PATCH, the shift move on
 * both bells, a refused move linking to the bell that has the grade), the
 * phone dock and the read-only view.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import type * as SchoolReads from '@edforge/api-client/school-reads'
import type * as BellService from '@/services/bell-schedule.service'
import type * as Api from '@/lib/api'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { BELLS, CLASSROOMS, COURSES, PROFILE } from './fixtures'

const perms = vi.hoisted(() => ({ granted: new Set<string>() }))
const route = vi.hoisted(() => ({ search: {} as Record<string, string>, navigate: vi.fn() }))
const svc = vi.hoisted(() => ({
  schoolUnread: false,
  apiGet: vi.fn(),
  year: vi.fn(),
  enrolment: vi.fn(),
  profile: vi.fn(),
  bells: vi.fn(),
  updateBell: vi.fn(),
  patchGrades: vi.fn(),
  grades: ['NUR', '1', '2', '11'] as string[],
  labels: {} as Record<string, Record<string, string>>,
  failed: false,
}))

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => perms.granted.has(`${action}:${resource}`),
  usePermissionCheck: () => (ctx: { action: string; resource: string }) => perms.granted.has(`${ctx.action}:${ctx.resource}`),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => route.search,
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string>; children: ReactNode }) => (
    <a href={search ? `${to}?${new URLSearchParams(search)}` : to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-hill', activeSchool: { name: 'Hill School' } }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' }),
}))
vi.mock('@/lib/settings/archetype', () => ({ useArchetype: () => 'GENERIC' }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof Api>()), apiGet: svc.apiGet }))
vi.mock('@/services/home.service', () => ({ getCurrentAcademicYear: svc.year, getEnrollmentSummary: svc.enrolment }))
vi.mock('@/services/shift-profile.service', () => ({ getShiftProfile: svc.profile }))
vi.mock('@/services/bell-schedule.service', async (importOriginal) => ({
  ...(await importOriginal<typeof BellService>()),
  getBellSchedules: svc.bells,
  updateBellSchedule: svc.updateBell,
}))
vi.mock('@/services/tenant.service', () => ({ tenantService: { patchSchoolGradeLevels: svc.patchGrades } }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({
  ...(await importOriginal<typeof SchoolReads>()),
  useSchoolEnabledGradeOptions: () => ({
    options: svc.grades.map((value) => ({ value, label: value })),
    isLoading: false,
    source: svc.grades.length > 0 ? 'enabledGradeLevels' : 'fallback',
    labels: svc.labels,
    failed: svc.failed || svc.schoolUnread,
    retry: vi.fn(),
  }),
}))

import ClassesPage from '../index'

const YEAR = { yearId: 'y-1', name: '2026-27', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active' }
const LATE = { ...BELLS[0]!, bellScheduleId: 'bell-late', bellScheduleName: 'Late shift', startTime: '12:00', endTime: '17:00', gradeLevels: ['9'] }

function serve({ bells = BELLS as unknown[] } = {}) {
  svc.year.mockResolvedValue(YEAR)
  svc.enrolment.mockResolvedValue({})
  svc.profile.mockResolvedValue(PROFILE)
  svc.bells.mockResolvedValue({ items: bells, total: bells.length, hasMore: false })
  svc.apiGet.mockImplementation((path: string) =>
    Promise.resolve(
      path === '/academics/sections/summary' ? { items: CLASSROOMS }
        : path === '/academics/courses' ? { items: COURSES, hasMore: false }
        : path === '/schools/school-hill' ? { enabledGradeLevels: svc.grades, gradeLevelLabels: svc.labels }
        : {},
    ),
  )
  svc.updateBell.mockResolvedValue({})
  svc.patchGrades.mockResolvedValue({})
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ClassesPage />
    </QueryClientProvider>,
  )
}

const card = (name: string) => screen.getByRole('button', { name: `Edit ${name}` }).closest('div') as HTMLElement

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  svc.schoolUnread = false
  perms.granted = new Set(['view:scheduling', 'create:scheduling', 'edit:scheduling', 'edit:gradelevels'])
  route.search = { manage: true } as never
  svc.grades = ['NUR', '1', '2', '11']
  svc.labels = {}
  svc.failed = false
  serve()
  setDesktop({ width: 1440, height: 900 })
})

afterEach(() => resetViewport())

describe('desktop (DeskClasses)', () => {
  it('lists grades by stage, with shifts, classroom bubbles and students; codes are not relabelled', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { level: 2, name: /Early years/ })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      // What to check comes before the cards, so it never squeezes them (#1069).
      '3 to check',
      'Early yearsNursery',
      'PrimaryGrade 1 to Grade 2',
      'Higher secondaryGrade 11',
    ])
    expect(screen.getByText('School year 2026-27 · 4 grades · 3 classes · 68 students')).toBeInTheDocument()
    const nursery = card('Nursery')
    expect(within(nursery).getByRole('img', { name: 'Morning shift' })).toBeInTheDocument()
    expect(within(nursery).getByText('41 students')).toBeInTheDocument()
    expect(within(nursery).getByRole('link', { name: 'Nursery B, 20 students, needs a class teacher' })).toHaveAttribute('href', '/academics/classrooms/s-nb')
    expect(within(card('Grade 1')).getByRole('img', { name: 'Day shift' })).toBeInTheDocument()
    expect(screen.getAllByText('No class yet, so no one can enrol')).toHaveLength(2)
    expect(screen.getByRole('navigation', { name: 'Setup steps' }).querySelector('[aria-current="step"]')).toHaveAttribute('href', '/academics/setup/classes')
  })

  it('offers no Add a grade when the school did not answer: saving would replace the whole grade list', async () => {
    svc.grades = []
    svc.failed = true
    renderPage()
    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add a grade/ })).toBeNull()
  })

  it('counts no students when the enrolment read fails: it asks to try again', async () => {
    svc.enrolment.mockRejectedValue(new Error('down'))
    renderPage()
    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add a grade/ })).toBeNull()
  })

  it('lists what to check with where to fix it', async () => {
    renderPage()
    const aside = await screen.findByRole('complementary', { name: '3 to check' })
    expect(within(aside).getAllByRole('link').map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ["Nursery B has no class teacherAttendance can't be takenAssign", '/academics/classrooms/s-nb/edit'],
      ['Grade 2 has no classNeeded before enrolmentAdd', '/academics/classrooms/create?grade=2'],
      ['Grade 11 has no classNeeded before enrolmentAdd', '/academics/classrooms/create?grade=11'],
    ])
  })

  it('shows the shift icons on a day without classes, from the bell list', async () => {
    svc.profile.mockResolvedValue({ ...PROFILE, classification: 'weekend', bell: null, gradeBells: [] })
    renderPage()
    await screen.findByRole('heading', { level: 2, name: /Early years/ })
    expect(within(card('Nursery')).getByRole('img', { name: 'Morning shift' })).toBeInTheDocument()
  })

  it('shows no shift icon when no bell lists grades', async () => {
    serve({ bells: BELLS.map((b) => ({ ...b, gradeLevels: [] })) })
    renderPage()
    await screen.findByRole('heading', { level: 2, name: /Early years/ })
    expect(screen.queryByRole('img', { name: /shift/ })).not.toBeInTheDocument()
  })

  it('reads only, without Add a grade, for someone who may change neither grades nor shifts', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText(/Ask a principal or an organization admin to change them/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add a grade/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Nursery' })).not.toBeInTheDocument()
  })

  it('opens the new classroom form on the grade that has none', async () => {
    renderPage()
    await screen.findByRole('heading', { level: 2, name: /Early years/ })
    const links = screen.getAllByRole('link', { name: 'Add first class' })
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/academics/classrooms/create?grade=2', '/academics/classrooms/create?grade=11'])
    expect(screen.getByRole('link', { name: /Move grades between shifts/ })).toBeInTheDocument()
  })

  it('shows no Add, Move or Create controls to someone who may not create classrooms', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText(/Ask a principal or an organization admin to change them/)).toBeInTheDocument()
    expect(screen.getAllByText('No class yet, so no one can enrol')).toHaveLength(2)
    expect(screen.getByText('Grade 2 has no class')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Add first class' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Add a class to/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Move grades between shifts/ })).not.toBeInTheDocument()
    const aside = screen.getByRole('complementary', { name: '3 to check' })
    expect(within(aside).queryByRole('link')).not.toBeInTheDocument()
    expect(within(aside).queryByText('Add')).not.toBeInTheDocument()
    expect(within(aside).queryByText('Assign')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /create/ })).not.toBeInTheDocument()
  })

  it('opens the grade form from a grade, and the new grade form from Add a grade', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Nursery' }))
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/academics/setup/classes', search: { manage: true, grade: 'NUR' }, replace: false })
    fireEvent.click(screen.getAllByRole('button', { name: /Add a grade/ })[0]!)
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/academics/setup/classes', search: { manage: true, grade: 'new' }, replace: false })
  })
})

describe('grade form (DeskGradeForm)', () => {
  it('offers no Add grade and opens no grade form while the school record could not be read', async () => {
    svc.schoolUnread = true
    svc.grades = []
    route.search = { manage: true, grade: 'new' } as never
    renderPage()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add a grade/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Save|^Add grade/ })).not.toBeInTheDocument()
    expect(svc.patchGrades).not.toHaveBeenCalled()
    svc.schoolUnread = false
  })

  it('saves the name with every grade and saved name, in catalog order', async () => {
    svc.labels = { '1': { en: 'One' }, '12': { en: 'Gone' } }
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    const name = await screen.findByLabelText('Your name')
    expect(name).toHaveValue('Nursery')
    expect(screen.getByText('Early Childhood Development')).toBeInTheDocument()
    fireEvent.change(name, { target: { value: 'Little ones' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(svc.patchGrades).toHaveBeenCalledWith('school-hill', { enabledGradeLevels: ['NUR', '1', '2', '11'], gradeLevelLabels: { NUR: { en: 'Little ones' }, '1': { en: 'One' } } }),
    )
    expect(svc.updateBell).not.toHaveBeenCalled()
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/academics/setup/classes', search: { manage: true }, replace: true })
  })

  it('refuses a name another grade has', async () => {
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'grade 1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findAllByText('Another grade already has this name.')).not.toHaveLength(0)
    expect(svc.patchGrades).not.toHaveBeenCalled()
  })

  it('moves a grade to another shift: off the old bell, onto the new one', async () => {
    serve({ bells: [...BELLS, LATE] })
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    fireEvent.click(await screen.findByRole('radio', { name: /Late shift/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.updateBell).toHaveBeenCalledTimes(2))
    expect(svc.updateBell.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['bell-morning', { gradeLevels: ['PG'] }],
      ['bell-late', { gradeLevels: ['9', 'NUR'] }],
    ])
    expect(svc.patchGrades).not.toHaveBeenCalled()
  })

  it('links to the bell that already has the grade when the move is refused, and puts the grade back', async () => {
    serve({ bells: [...BELLS, LATE] })
    svc.updateBell.mockImplementation((_s: string, id: string) =>
      id === 'bell-late'
        ? Promise.reject({
            config: { url: `/schools/school-hill/bell-schedules/${id}` },
            response: { status: 409, data: { code: 'BELL_GRADE_CONFLICT', message: 'x', meta: { bellScheduleId: 'bell-other', gradeLevels: ['NUR'] } } },
          })
        : Promise.resolve({}),
    )
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    fireEvent.click(await screen.findByRole('radio', { name: /Late shift/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const link = await screen.findByRole('link', { name: 'Open that shift' })
    expect(link).toHaveAttribute('href', '/academics/setup/day?shift=bell-other')
    expect(screen.getByText(/Another bell already covers NUR/)).toBeInTheDocument()
    expect(svc.updateBell.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['bell-morning', { gradeLevels: ['PG'] }],
      ['bell-late', { gradeLevels: ['9', 'NUR'] }],
      ['bell-morning', { gradeLevels: ['PG', 'NUR'] }],
    ])
  })

  it('adds a grade from the ones the school does not have, then puts it on its shift', async () => {
    route.search = { grade: 'new', manage: true } as never
    renderPage()
    fireEvent.click(await screen.findByRole('radio', { name: /Grade 3/ }))
    fireEvent.click(screen.getByRole('radio', { name: /Morning shift/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add grade' }))
    await waitFor(() => expect(svc.updateBell).toHaveBeenCalledTimes(1))
    expect(svc.patchGrades).toHaveBeenCalledWith('school-hill', { enabledGradeLevels: ['NUR', '1', '2', '3', '11'], gradeLevelLabels: {} })
    expect(svc.updateBell.mock.calls[0]!.slice(1, 3)).toEqual(['bell-morning', { gradeLevels: ['PG', 'NUR', '3'] }])
    expect(screen.queryByRole('radio', { name: /Nursery/ })).not.toBeInTheDocument()
  })

  it('keeps a grade someone else added after the page loaded', async () => {
    route.search = { grade: 'new' }
    const usual = svc.apiGet.getMockImplementation()!
    svc.apiGet.mockImplementation((path: string) =>
      path === '/schools/school-hill' ? Promise.resolve({ enabledGradeLevels: [...svc.grades, '4'], gradeLevelLabels: {}, version: 9 }) : usual(path),
    )
    renderPage()
    fireEvent.click(await screen.findByRole('radio', { name: /Grade 3/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add grade' }))
    await waitFor(() => expect(svc.patchGrades).toHaveBeenCalledWith('school-hill', { enabledGradeLevels: ['NUR', '1', '2', '3', '4', '11'], gradeLevelLabels: {}, expectedVersion: 9 }))
  })

  it('links Add a classroom to the new classroom form, on that grade (#1038)', async () => {
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    expect(await screen.findByRole('link', { name: 'Add a Nursery classroom, opens the new classroom form' })).toHaveAttribute('href', '/academics/classrooms/create?grade=NUR')
  })

  it('leaves Add a classroom off the grade form for someone who may edit grades but not create classrooms', async () => {
    perms.granted = new Set(['view:scheduling', 'edit:gradelevels'])
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Add a Nursery classroom/ })).not.toBeInTheDocument()
  })
})

describe('phone (PhoneClasses)', () => {
  beforeEach(() => setPhone())

  it('shows the figures, what to check and grades by stage, with Add a grade on the dock', async () => {
    renderPage()
    expect(await screen.findByText('To check')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Setup steps' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Nursery/ })).toHaveTextContent('41 students')
    expect(screen.getByRole('button', { name: /Grade 11/ })).toHaveTextContent('Add classroom')
    const chrome = getPhoneChrome()
    expect(chrome).toMatchObject({ chrome: 'pushed', title: 'Grades and classes', primaryAction: { label: 'Add a grade' } })
    chrome!.primaryAction!.onPress()
    expect(route.navigate).toHaveBeenLastCalledWith({ to: '/academics/setup/classes', search: { manage: true, grade: 'new' }, replace: false })
  })

  it('shows no Add classroom pill or link to someone who may not create classrooms', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText('To check')).toBeInTheDocument()
    expect(screen.queryByText('Add classroom')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Grade 11/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /to check/i })).not.toBeInTheDocument()
    expect(screen.getAllByText('No classroom yet')).toHaveLength(2)
  })

  it('leaves Add a classroom off the grade sheet for someone who may not create classrooms', async () => {
    perms.granted = new Set(['view:scheduling', 'edit:gradelevels'])
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).queryByRole('link', { name: 'Add a classroom' })).not.toBeInTheDocument()
  })

  it('opens the grade sheet and saves from it', async () => {
    route.search = { grade: 'NUR', manage: true } as never
    renderPage()
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByRole('textbox'), { target: { value: 'Little ones' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(svc.patchGrades).toHaveBeenCalledWith('school-hill', { enabledGradeLevels: ['NUR', '1', '2', '11'], gradeLevelLabels: { NUR: { en: 'Little ones' } } }))
  })
})

describe('settings page (drawn)', () => {
  beforeEach(() => {
    route.search = {}
  })

  it('says the grades in sentences and opens a single grade in the grade form', async () => {
    renderPage()
    expect(await screen.findByText('The school teaches Nursery to Grade 11: 4 grades')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Nursery/ })).toHaveAttribute('href', '/academics/setup/classes?grade=NUR')
    expect(screen.getByRole('link', { name: 'Shifts, names, classes and more' })).toHaveAttribute('href', '/academics/setup/classes?manage=true')
  })

  it('reads only for someone who cannot change grades or shifts', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText(/Ask a principal or an organization admin to change them/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Nursery/ })).toHaveAttribute('href', '/academics/setup/classes?manage=true')
  })

  it('offers the first grade when there is none', async () => {
    svc.grades = []
    renderPage()
    expect(await screen.findByRole('link', { name: 'Add a grade' })).toHaveAttribute('href', '/academics/setup/classes?grade=new')
  })
})
