/**
 * The Schools hub on a tablet and a desktop (S12-01, P-6 board 1): the group
 * band with a tile per school and figures that add up from the rows, then
 * one row per school (cards on a tablet, a table on a desktop), needs you
 * first. A row makes the school active and opens its Academics.
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { School } from '@edforge/types'
import { schoolRow } from '@/test/personas'
import { resetViewport, setDesktop, setTablet } from '../../../../../../../test-utils/phone'

const navigate = vi.hoisted(() => vi.fn())
const choose = vi.hoisted(() => vi.fn())
const state = vi.hoisted(() => ({
  schools: [] as School[],
  layout: 'desktop' as string,
  canSeeMoney: true,
  archetype: 'PABSON' as string | null,
  /** Classrooms taken per school today, of two. */
  taken: {} as Record<string, number>,
  reads: [] as string[],
  /** Schools whose overview carries no day summary. */
  noSummary: new Set<string>(),
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Navigate: ({ to }: { to: string }) => <p data-testid="redirect">{to}</p>,
}))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useBreakpoint: () => state.layout }))
vi.mock('../../../../hooks/useHomeGreeting', () => ({ useHomeGreeting: () => ({ greeting: '', date: 'Sunday 21 Mangsir' }) }))
vi.mock('../../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', currency: 'NPR', locale: 'en-US' }),
  useTenant: () => ({ tenantName: 'Suryodaya Education Group', archetype: state.archetype }),
}))
vi.mock('@edforge/abac', () => ({ useCanAccess: () => state.canSeeMoney }))
vi.mock('../../../../hooks/useSchoolChoices', () => ({
  useSchoolChoices: () => ({
    schools: state.schools,
    activeSchool: state.schools[0],
    activeSchoolId: state.schools[0]?.id ?? null,
    isTenantAdmin: true,
    isLoading: false,
    isTransitioning: false,
    choose,
  }),
}))
vi.mock('../../../../hooks/useHomeData', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useShortMoney: () => (amount: number) => `NPR ${amount}`,
}))

/** Each school's fixture: Montessori has nothing marked, Secondary half, Basic everything. */
const FIX: Record<string, { invoiced: number; collected: number }> = {
  'school-m': { invoiced: 1000, collected: 580 },
  'school-s': { invoiced: 4000, collected: 920 },
  'school-b': { invoiced: 2000, collected: 820 },
}

vi.mock('../../../../services/home.service', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getCurrentAcademicYear: async (id: string) => {
    state.reads.push(`year:${id}`)
    return { yearId: `year-${id}`, name: '2083', startDate: '', endDate: '', status: 'active' }
  },
  getAttendanceOverview: async (id: string) => {
    const taken = state.taken[id] ?? 0
    return {
      isInstructionalDay: true,
      todaySummary: state.noSummary.has(id) ? undefined : { date: '', totalStudents: 80, totalRecorded: taken * 40, present: 0, absent: 0, late: 0, excused: 0, attendanceRate: taken * 46.5 },
      sectionCompletion: {
        totalSections: 2,
        sectionsWithAttendance: taken,
        sections: [
          { sectionId: 'a', sectionNumber: '1', courseName: 'Class 1', studentCount: 40, recordedCount: taken >= 1 ? 40 : 0, isComplete: taken >= 1 },
          { sectionId: 'b', sectionNumber: '1', courseName: 'Class 2', studentCount: 40, recordedCount: taken >= 2 ? 40 : 0, isComplete: taken >= 2 },
        ],
      },
    }
  },
  getYearClassrooms: async () => [{ sectionId: 'a', currentEnrollment: 30 }, { sectionId: 'b', currentEnrollment: 30 }],
  getAttendanceTrend: async () => [90, 91, 92].map((attendanceRate) => ({ date: '', attendanceRate })),
}))
vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  paymentKeys: { dashboard: (schoolId: string, params?: unknown) => ['payments', 'dashboard', schoolId, params] },
  getDashboardSummary: async (id: string) => {
    const f = FIX[id]
    const outstanding = f.invoiced - f.collected
    return { totalCollected: f.collected, totalInvoiced: f.invoiced, outstanding, agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: outstanding }] }
  },
}))

import { WideSchoolsHub } from '../WideSchoolsHub'
import { getAttendanceOverview, getYearClassrooms } from '../../../../services/home.service'
import { classroomsDueToday, readTodayAttendance } from '../../../../hooks/useHomeData'
import { getDashboardSummary, owedSummary } from '@edforge/finance-services'

const SCHOOLS: School[] = [
  schoolRow('scoggins', { id: 'school-s', name: 'Suryodaya Secondary School', code: 'SS' }),
  schoolRow('goldenGate', { id: 'school-b', name: 'Suryodaya Basic School', code: 'SB' }),
  schoolRow('himalayan', { id: 'school-m', name: 'Suryodaya Montessori', code: 'SM' }),
]

function show() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <WideSchoolsHub />
    </QueryClientProvider>,
  )
}

const rowNames = (table: HTMLElement) => within(table).getAllByRole('row').slice(1).map((r) => within(r).getByRole('link').textContent)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  setDesktop()
  vi.clearAllMocks()
  state.schools = SCHOOLS
  state.layout = 'desktop'
  state.canSeeMoney = true
  state.archetype = 'PABSON'
  state.taken = { 'school-m': 0, 'school-s': 1, 'school-b': 2 }
  state.reads = []
  state.noSummary = new Set()
})

afterEach(() => resetViewport())

describe('Schools hub on a desktop (S12-01)', () => {
  it('opens with the group and the day above the page’s one title, and a way to add a school', () => {
    show()
    expect(screen.getByRole('heading', { level: 1, name: 'Schools' })).toBeInTheDocument()
    expect(screen.getByText('Suryodaya Education Group · Sunday 21 Mangsir')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a school' })).toHaveAttribute('href', '/settings/organization/schools/new')
  })

  it('draws the group band: a tile per school by its short name, then figures that add up from the rows', async () => {
    show()
    const band = screen.getByRole('region', { name: 'Suryodaya Education Group' })
    expect(within(band).getByText('3 schools')).toBeInTheDocument()
    const tiles = within(band).getByRole('list', { name: 'Each school today' })
    await waitFor(() => expect(within(tiles).getByText('Not marked')).toBeInTheDocument())
    expect(within(tiles).getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent)).toEqual(['Montessori', 'Secondary School', 'Basic School'])
    expect(within(tiles).getByText('1 of 2 taken')).toBeInTheDocument()
    expect(within(tiles).getByText('93% present')).toBeInTheDocument()

    // 80 + 80 + 80 students; 0 + 40 + 80 marked, 0 + 1 + 2 of 6 classrooms;
    // 580 + 920 + 820 of 1000 + 4000 + 2000 paid (33%); two schools need you.
    expect(within(band).getByText('240')).toBeInTheDocument()
    expect(within(band).getByText('80 + 80 + 80')).toBeInTheDocument()
    expect(within(band).getByText('120')).toBeInTheDocument()
    expect(within(band).getByText('of 240 marked')).toBeInTheDocument()
    expect(within(band).getByRole('img', { name: '120 of 240 students marked' })).toBeInTheDocument()
    expect(within(band).getByText('3 of 6 classrooms taken')).toBeInTheDocument()
    expect(within(band).getByText('33%')).toBeInTheDocument()
    expect(within(band).getByText('of NPR 7000')).toBeInTheDocument()
    expect(within(band).getByText('NPR 2320 collected this year · by value')).toBeInTheDocument()
    expect(within(band).getByText('Montessori · Secondary School')).toBeInTheDocument()
    expect(within(band).getByText('items')).toBeInTheDocument()
  })

  it('lists the schools as a table, needs you first, then by name', async () => {
    show()
    const table = screen.getByRole('table', { name: 'Schools' })
    await waitFor(() => expect(rowNames(table)).toEqual(['Suryodaya Montessori', 'Suryodaya Secondary School', 'Suryodaya Basic School']))
    const montessori = within(table).getAllByRole('row')[1]
    expect(within(montessori).getByText('Not marked')).toBeInTheDocument()
    expect(within(montessori).getByText('0 of 80 marked')).toBeInTheDocument()
    expect(within(montessori).getByText('0 of 2 classrooms')).toBeInTheDocument()
    expect(within(montessori).getByText('58% of NPR 1000')).toBeInTheDocument()
    const secondary = within(table).getAllByRole('row')[2]
    expect(within(secondary).getByText('1 classroom to mark')).toBeInTheDocument()
    const basic = within(table).getAllByRole('row')[3]
    expect(within(basic).getByText('93% present')).toBeInTheDocument()
    expect(within(basic).getByText('all 2 classrooms')).toBeInTheDocument()
    expect(within(basic).getByText('Nothing needs you')).toBeInTheDocument()
  })

  it('a row makes that school active and opens its Academics', async () => {
    show()
    const table = screen.getByRole('table', { name: 'Schools' })
    await waitFor(() => expect(rowNames(table)[0]).toBe('Suryodaya Montessori'))
    fireEvent.click(within(table).getByRole('link', { name: 'Suryodaya Montessori' }))
    expect(choose).toHaveBeenCalledWith('school-m')
    expect(navigate).toHaveBeenCalledWith({ href: '/academics' })
  })

  it('leaves the fees column out without billing access, and every figure out until each school answers', async () => {
    state.canSeeMoney = false
    show()
    const band = screen.getByRole('region', { name: 'Suryodaya Education Group' })
    expect(within(band).getByRole('status', { name: 'Loading each school’s figures' })).toBeInTheDocument()
    await waitFor(() => expect(within(band).getByText('of 240 marked')).toBeInTheDocument())
    expect(within(band).queryByText('Fees paid')).not.toBeInTheDocument()
  })

  it('ends with the group: Organization in Settings, and the schools still setting up', () => {
    state.schools = [...SCHOOLS, schoolRow('westfield', { id: 'school-new', name: 'Suryodaya Plus Two', status: 'setup' })]
    show()
    const group = screen.getByRole('region', { name: 'The group' })
    expect(within(group).getByRole('link', { name: /Organization/ })).toHaveAttribute('href', '/settings/organization')
    expect(within(group).getByText('3 schools · in Settings')).toBeInTheDocument()
    expect(within(group).getByRole('link', { name: /1 school still setting up/ })).toBeInTheDocument()
  })
})

describe('Schools hub on a tablet (S12-01)', () => {
  it('lists the schools as card rows with the week line and the classrooms ring', async () => {
    setTablet()
    state.layout = 'tablet'
    show()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const list = screen.getByRole('region', { name: 'Schools' })
    const row = within(list).getByRole('link', { name: /Suryodaya Secondary School/ })
    await waitFor(() => expect(within(row).getByText('40 of 80 marked · 1 of 2 classrooms')).toBeInTheDocument())
    expect(within(row).getByText('23% of NPR 4000')).toBeInTheDocument()
    expect(within(row).getByRole('img', { name: 'Last 7 days' })).toBeInTheDocument()
    expect(within(row).getByRole('img', { name: '1 of 2 classrooms taken' })).toBeInTheDocument()
    // Secondary is already the active school: the row only opens it.
    fireEvent.click(row)
    expect(choose).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith({ href: '/academics' })
  })
})

describe('Each school’s figures are Finance’s and Today’s (S12-03, L-21, L-22)', () => {
  it('a row’s fees are the owed model’s paid so far, and its attendance is Today’s, from the same reads', async () => {
    show()
    const table = screen.getByRole('table', { name: 'Schools' })
    await waitFor(() => expect(rowNames(table)[0]).toBe('Suryodaya Montessori'))
    for (const s of SCHOOLS) {
      const row = within(table).getByRole('link', { name: s.name }).closest('tr')!
      // Finance: the year's dashboard summary through owedSummary (the Finance overview's paid-so-far figure).
      const owed = owedSummary(await getDashboardSummary(s.id, { academicYear: '2083' }))
      if (!owed.ok) throw new Error('fixture must give owed figures')
      expect(within(row).getByText(`${Math.round(owed.paidSoFar.rate!)}% of NPR ${owed.paidSoFar.billed}`)).toBeInTheDocument()
      // Today: the attendance overview over the classrooms due today, and the day summary's students.
      const overview = await getAttendanceOverview(s.id, `year-${s.id}`, '')
      const today = readTodayAttendance(overview, null, false, classroomsDueToday(overview, await getYearClassrooms(s.id, `year-${s.id}`), false))
      if (today.taken < today.total) {
        expect(within(row).getByText(`${overview.todaySummary!.totalRecorded} of ${overview.todaySummary!.totalStudents} marked`)).toBeInTheDocument()
        expect(within(row).getByText(`${today.taken} of ${today.total} classrooms`)).toBeInTheDocument()
      } else {
        expect(within(row).getByText(`${Math.round(today.rate!)}% present`)).toBeInTheDocument()
        expect(within(row).getByText(`all ${today.total} classrooms`)).toBeInTheDocument()
      }
    }
  })

  it('the band is the sum of the rows, and drops a figure a school cannot give', async () => {
    const { unmount } = show()
    const band = screen.getByRole('region', { name: 'Suryodaya Education Group' })
    await waitFor(() => expect(within(band).getByText('of 240 marked')).toBeInTheDocument())
    unmount()

    // No day summary for one school: the students fall back to its classrooms, the marked column goes.
    state.noSummary = new Set(['school-s'])
    show()
    const again = screen.getByRole('region', { name: 'Suryodaya Education Group' })
    await waitFor(() => expect(within(again).getByText('of 6 classrooms taken')).toBeInTheDocument())
    expect(within(again).queryByText(/^of \d+ marked$/)).not.toBeInTheDocument()
    expect(within(again).getByText('80 + 60 + 80')).toBeInTheDocument()
  })
})

describe('Districts from the schools, the association from the archetype (S12-04, L-25, L-26)', () => {
  const at = (district: string, province = 'Bagmati Province') => ({ address: { street1: '', city: '', state: '', postalCode: '', country: 'NPL', district, province } })
  const placed = () => [
    { ...SCHOOLS[0], ...at('Lalitpur') },
    { ...SCHOOLS[1], ...at('Bhaktapur') },
    { ...SCHOOLS[2], ...at('Kathmandu') },
  ]

  it('counts and names the districts when every school has one, in the header and on Organization', () => {
    state.schools = placed()
    show()
    const band = screen.getByRole('region', { name: 'Suryodaya Education Group' })
    expect(within(band).getByText('3 schools in 3 districts: Bhaktapur, Kathmandu, Lalitpur')).toBeInTheDocument()
    const group = screen.getByRole('region', { name: 'The group' })
    expect(within(group).getByText('3 schools in 3 districts · in Settings')).toBeInTheDocument()
  })

  it('counts a shared district once', () => {
    state.schools = placed().map((s) => ({ ...s, ...at('Kathmandu') }))
    show()
    expect(screen.getByText('3 schools in 1 district: Kathmandu')).toBeInTheDocument()
  })

  it('claims no district count when a school has none', () => {
    state.schools = [...placed().slice(0, 2), SCHOOLS[2]]
    show()
    const band = screen.getByRole('region', { name: 'Suryodaya Education Group' })
    expect(within(band).getByText('3 schools')).toBeInTheDocument()
    expect(within(band).queryByText(/district/)).not.toBeInTheDocument()
  })

  it('a PABSON tenant’s group is a member of PABSON, with the province the schools share', () => {
    state.schools = placed()
    show()
    const group = screen.getByRole('region', { name: 'The group' })
    const row = within(group).getByText('Association').closest('li')!
    expect(row).toHaveTextContent('PABSON · Bagmati Province')
    expect(row).toHaveTextContent('Member')
    expect(within(row).queryByRole('link')).not.toBeInTheDocument()
  })

  it('names no province when the schools are in more than one', () => {
    state.schools = [{ ...SCHOOLS[0], ...at('Lalitpur') }, { ...SCHOOLS[1], ...at('Chitwan', 'Bagmati Province') }, { ...SCHOOLS[2], ...at('Kaski', 'Gandaki Province') }]
    show()
    const row = within(screen.getByRole('region', { name: 'The group' })).getByText('Association').closest('li')!
    expect(row).toHaveTextContent('PABSON')
    expect(row).not.toHaveTextContent('Province')
  })

  it.each(['GENERIC', 'NAIS_US', null])('a %s tenant shows no association', (archetype) => {
    state.archetype = archetype
    state.schools = placed()
    show()
    expect(within(screen.getByRole('region', { name: 'The group' })).queryByText('Association')).not.toBeInTheDocument()
  })

  it('never shows an education authority: nothing on the page reads one', () => {
    state.schools = placed()
    show()
    expect(screen.queryByText(/authority|department of education|https?:\/\//i)).not.toBeInTheDocument()
  })
})
