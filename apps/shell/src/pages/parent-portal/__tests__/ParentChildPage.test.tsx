/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const at = vi.hoisted(() => ({
  children: [] as Record<string, string>[],
  studentId: 'stu-1',
  view: undefined as string | undefined,
  flag: true,
  parent: true,
  online: true,
}))
const useInvoices = vi.hoisted(() => vi.fn())

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn() }))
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
vi.mock('@edforge/api-client', () => ({ readDomainCode: (e: { code?: string }) => e?.code ?? null }))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useOnlineStatus: () => at.online }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {} }))
vi.mock('@edforge/i18n', () => {
  const t = (k: string) => k
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})
vi.mock('@tanstack/react-router', () => ({
  Navigate: () => <p>sent away</p>,
  useNavigate: () => vi.fn(),
  useParams: () => ({ studentId: at.studentId }),
  useSearch: () => ({ view: at.view }),
}))

import { apiGet, apiPost } from '../../../lib/api'
import ParentChildPage from '../ParentChildPage'

const mockedGet = apiGet as unknown as ReturnType<typeof vi.fn>
const mockedPost = apiPost as unknown as ReturnType<typeof vi.fn>

const visit = { visitId: 'v1', arrivedAt: '2026-02-09T13:20:00Z', message: 'Rested and went back.', toldAt: '2026-02-09T14:05:00Z', acknowledgedAt: null }
const incident = { incidentId: 'i1', occurredAt: '2026-01-14T12:05:00Z', message: 'Scraped an elbow.', toldAt: '2026-01-14T13:00:00Z', acknowledgedAt: '2026-01-14T16:30:00Z' }
type Read = object[] | Error
/** The record as usual; the two note reads answer what the test says. */
function notesAnswer(health: Read, incidents: Read) {
  const answer = (r: Read) => (r instanceof Error ? Promise.reject(r) : Promise.resolve({ items: r }))
  mockedGet.mockImplementation((url: string) => {
    if (url === '/academics/health-room/family') return answer(health)
    if (url === '/academics/incidents/family') return answer(incidents)
    if (url === '/academics/students/stu-1') return Promise.resolve(record)
    return Promise.resolve(url.endsWith('/attendance') ? { items: [] } : [])
  })
}
const off = (code: string) => Object.assign(new Error('off'), { code })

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
    at.view = 'notes'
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

  it('says so when a line could not be read, rather than leaving it blank', async () => {
    const answer = mockedGet.getMockImplementation()!
    mockedGet.mockImplementation((url: string) => (url.endsWith('/sections') ? Promise.reject(new Error('down')) : answer(url)))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('child.failed')
    expect(screen.getByText('child.details')).toBeInTheDocument()
  })

  it('says so when the fees cannot be read, and reads them again on Try again', async () => {
    const refetch = vi.fn()
    useInvoices.mockReturnValue({ data: undefined, isLoading: false, error: new Error('down'), refetch })
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('child.failed')
    expect(screen.queryByText('child.lateTitle')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'child.retry' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('says so when classwork cannot be read, rather than dropping Coming up', async () => {
    const answer = mockedGet.getMockImplementation()!
    mockedGet.mockImplementation((url: string) => {
      if (url.endsWith('/sections')) return Promise.resolve([{ sectionId: 'sec-1', courseName: 'Science' }])
      if (url === '/academics/classwork') return Promise.reject(new Error('down'))
      return answer(url)
    })
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('child.failed')
    const before = mockedGet.mock.calls.filter(([url]) => url === '/academics/classwork').length
    fireEvent.click(screen.getByRole('button', { name: 'child.retry' }))
    await waitFor(() => expect(mockedGet.mock.calls.filter(([url]) => url === '/academics/classwork').length).toBeGreaterThan(before))
  })

  it("draws the family's details: sex, this year's entry and the home language", async () => {
    at.view = 'details'
    const answer = mockedGet.getMockImplementation()!
    mockedGet.mockImplementation((url: string) => {
      if (url === '/academics/students/stu-1') return Promise.resolve({ ...record, gender: 'female', residency: 'day_scholar', homeLanguage: 'English' })
      if (url === '/academics/students/stu-1/profile') return Promise.resolve({ currentEnrollment: { enrollmentDate: '2026-02-24' } })
      return answer(url)
    })
    renderPage()
    expect(await screen.findByText('child.enteredOn')).toBeInTheDocument()
    expect(screen.getByText('child.sexes.female')).toBeInTheDocument()
    expect(screen.getByText('English')).toBeInTheDocument()
  })

  it("never says there is nothing on record when the health record was left out", async () => {
    at.view = 'health'
    const answer = mockedGet.getMockImplementation()!
    mockedGet.mockImplementation((url: string) => (url === '/academics/students/stu-1' ? Promise.resolve({ ...record, withheldFields: ['medicalInfo'] }) : answer(url)))
    renderPage()
    expect(await screen.findByRole('heading', { name: 'child.health' })).toBeInTheDocument()
    await waitFor(() => expect(mockedGet).toHaveBeenCalled())
    expect(screen.queryByText('child.noneOnRecord')).not.toBeInTheDocument()
  })

  describe('notes from school', () => {
    beforeEach(() => {
      at.online = true
      mockedPost.mockReset()
    })

    it('leads with an unread note and counts it on the row', async () => {
      notesAnswer([visit], [incident])
      renderPage()
      expect(await screen.findByText('child.notes.card')).toBeInTheDocument()
      expect(screen.getByText('child.notes.toRead')).toBeInTheDocument()
    })

    it.each([
      ['one read fails', [], new Error('down')],
      ['both reads fail', new Error('down'), new Error('down')],
    ])("says it couldn't check, never the last date, when %s", async (_, health, incidents) => {
      notesAnswer(health as Read, incidents as Read)
      renderPage()
      expect(await screen.findByText('child.notes.unchecked')).toBeInTheDocument()
      expect(screen.queryByText('child.notes.last')).not.toBeInTheDocument()
    })

    it('never says there are no notes when the reads fail', async () => {
      at.view = 'notes'
      notesAnswer(new Error('down'), new Error('down'))
      renderPage()
      expect(await screen.findByRole('alert')).toHaveTextContent('child.notes.failedAll')
      expect(screen.queryByText('child.notes.none')).not.toBeInTheDocument()
    })

    it('leaves out a switched-off part, and the row when both are off', async () => {
      notesAnswer(off('HEALTH_ROOM_DISABLED'), [incident])
      const one = renderPage()
      expect(await screen.findByText('child.notes.last')).toBeInTheDocument()
      one.unmount()
      notesAnswer(off('HEALTH_ROOM_DISABLED'), off('INCIDENTS_DISABLED'))
      renderPage()
      await screen.findByText('child.details')
      await waitFor(() => expect(screen.queryByText('child.notes.title')).not.toBeInTheDocument())
    })

    it('marks a note read, and says so when it did not save', async () => {
      at.view = 'notes'
      notesAnswer([visit], [])
      mockedPost.mockRejectedValueOnce(new Error('down')).mockResolvedValue({ ...visit, acknowledgedAt: '2026-02-09T15:00:00Z' })
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'child.notes.iveRead' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('child.notes.notSaved')
      fireEvent.click(screen.getByRole('button', { name: 'child.retry' }))
      expect(await screen.findByText('child.notes.read')).toBeInTheDocument()
      expect(mockedPost).toHaveBeenLastCalledWith('/academics/health-room/visits/v1/acknowledge', { studentId: 'stu-1' }, { meta: { roleContext: 'Parent' } })
    })

    it("cannot mark a note read while offline", async () => {
      at.view = 'notes'
      at.online = false
      notesAnswer([visit], [])
      renderPage()
      expect(await screen.findByRole('button', { name: 'child.notes.iveRead' })).toBeDisabled()
    })
  })
})
