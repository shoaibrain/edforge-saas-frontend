/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const at = vi.hoisted(() => ({
  children: [] as Record<string, string>[],
  studentId: 'stu-1',
  view: undefined as string | undefined,
  flag: true,
  parent: true,
}))
const useInvoices = vi.hoisted(() => vi.fn())

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn() }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { email: 'sarah@example.com' } }),
}))
vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => ({ timezone: 'UTC' }),
  useShell: () => ({ activeSchoolYear: { id: 'y1' } }),
}))
vi.mock('../../../hooks/useParentChildren', () => ({
  useParentChildren: () => ({ children: at.children, isParent: at.parent, isLoading: false, error: null, refetch: vi.fn() }),
}))
vi.mock('../../../hooks/useAllStudentInvoices', () => ({ useAllStudentInvoices: (...args: unknown[]) => useInvoices(...args) }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ formatWhole: (n: number) => String(n) }) }))
vi.mock('../../../components/secure/RequirePermission', () => ({ RequirePermission: () => <p>school staff only</p> }))
vi.mock('@edforge/abac', () => ({
  useAcadFlag: () => at.flag,
}))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => false }))
vi.mock('@edforge/api-client/hooks', () => ({
  useRecipients: () => ({ rows: [] }),
  useStudentLeave: () => ({ data: undefined }),
}))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {} }))
vi.mock('@edforge/i18n', () => {
  const t = (k: string) => k
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ studentId: at.studentId }),
  useSearch: () => ({ view: at.view }),
}))

import { apiGet } from '../../../lib/api'
import ParentChildPage from '../ParentChildPage'

const mockedGet = apiGet as unknown as ReturnType<typeof vi.fn>

/** What the server holds beyond what the drawing names: none of it may reach the screen. */
const record = {
  studentId: 'stu-1',
  firstName: 'Ava',
  lastName: 'Hernandez',
  currentGradeLevel: '5',
  dateOfBirth: '2016-03-14',
  studentNumber: 'S-100',
  notes: 'STAFF NOTE',
  specialPrograms: ['PROGRAMME'],
  belowPovertyLine: true,
  scholarshipCategory: 'SCHOLARSHIP',
  guardians: [
    { guardianId: 'g1', firstName: 'Sarah', lastName: 'Hernandez', relationship: 'mother', phone: '555-0112', email: 'sarah@example.com', employer: 'EMPLOYER' },
    { guardianId: 'g2', firstName: 'Robert', lastName: 'Hernandez', relationship: 'father', email: 'robert@example.com', occupation: 'OCCUPATION' },
  ],
  emergencyContacts: [{ name: 'EMERGENCY', relationship: 'aunt', phone: '555-0199' }],
  contactInfo: { email: 'CHILD@example.com', address: { street1: '3 Briar Hill', city: 'Ridgeton' } },
}
const HIDDEN = /STAFF NOTE|PROGRAMME|SCHOLARSHIP|EMPLOYER|OCCUPATION|EMERGENCY|example\.com|555-0199/

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ParentChildPage />
    </QueryClientProvider>,
  )
}

describe('ParentChildPage', () => {
  beforeEach(() => {
    Object.assign(at, { studentId: 'stu-1', view: undefined, flag: true, parent: true })
    at.children = [{ studentId: 'stu-1', schoolId: 'school-1', firstName: 'Ava', lastName: 'Hernandez', gradeLevel: '5' }]
    useInvoices.mockReset()
    useInvoices.mockReturnValue({ data: { items: [] }, isLoading: false })
    mockedGet.mockReset()
    mockedGet.mockImplementation((url: string) => {
      if (url === '/academics/students/stu-1') return Promise.resolve(record)
      if (url.endsWith('/sections')) return Promise.resolve([])
      if (url.endsWith('/attendance')) return Promise.resolve({ items: [] })
      return Promise.resolve([])
    })
  })

  it("reads nothing about a student who isn't one of this parent's own", () => {
    at.studentId = 'someone-else'
    renderPage()
    expect(screen.getByRole('heading', { name: 'child.gone' })).toBeInTheDocument()
    expect(mockedGet).not.toHaveBeenCalled()
    expect(useInvoices).not.toHaveBeenCalled()
  })

  it('shows and reads nothing for an adult the server lists no child for', () => {
    at.children = []
    renderPage()
    expect(screen.queryByText(/Ava/)).not.toBeInTheDocument()
    expect(mockedGet).not.toHaveBeenCalled()
  })

  it.each(['flag', 'parent'] as const)('refuses the address as before without the %s', (without) => {
    at[without] = false
    renderPage()
    expect(screen.getByText('school staff only')).toBeInTheDocument()
    expect(mockedGet).not.toHaveBeenCalled()
  })

  it.each([undefined, 'family', 'details'])('puts on screen only what the drawing names (view %s)', async (view) => {
    at.view = view
    const { container } = renderPage()
    await screen.findAllByText(view === 'details' ? 'S-100' : view === 'family' ? 'Robert Hernandez' : 'child.youAnd')
    expect(container.textContent).not.toMatch(HIDDEN)
  })

  it('says so when the record cannot be read, and shows nothing from it', async () => {
    mockedGet.mockRejectedValue(new Error('refused'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('child.failed')
    expect(screen.queryByText('child.details')).not.toBeInTheDocument()
  })
})
