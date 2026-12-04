/**
 * Grade levels page (/academics/setup/grades), mocked at the apiGet/apiPatch
 * boundary: it shows the header school's grades by their own names, keeps the
 * reporting names behind a disclosure, saves the list in catalog order, and
 * reads only for a role without `gradelevels:edit`.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import { GRADE_LEVEL_OPTIONS } from '@aibrains/shared-types'
import { initSchoolPagesI18n } from '@/pages/settings/school/__tests__/school-pages-i18n'
import { i18n } from '@edforge/i18n'
import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'

vi.mock('@/lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const SCHOOL = 'school-hill'
const tenant = vi.hoisted(() => ({ archetype: null as string | null }))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }), useTenant: () => tenant }))
const auth = { user: null as UserIdentity | null }
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (select: (s: typeof auth) => unknown) => select(auth) }))

import { toast } from 'sonner'
import { apiGet, apiPatch } from '@/lib/api'
import SchoolGradesPage from '../grades'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

const PRINCIPAL: UserIdentity = { id: 'u-p', email: 'p@school.example', name: 'P', globalRole: 'StandardUser', tenantId: 't1', assignments: { [SCHOOL]: 'Principal' } }
const TEACHER: UserIdentity = { id: 'u-t', email: 't@school.example', name: 'T', globalRole: 'StandardUser', tenantId: 't1', assignments: { [SCHOOL]: 'Teacher' } }

function serveSchool(enabledGradeLevels: string[]) {
  mock(apiGet).mockImplementation((url: string) => {
    if (url === `/schools/${SCHOOL}`) return Promise.resolve({ schoolId: SCHOOL, schoolName: 'Hill School', enabledGradeLevels })
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function renderPage(user: UserIdentity, server: Partial<ABACContextValue> = {}) {
  auth.user = user
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, ...server }}>
        <SchoolGradesPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initSchoolPagesI18n()
})

beforeEach(() => {
  vi.clearAllMocks()
  tenant.archetype = null
})

describe('Grade levels page', () => {
  it("shows the active school's grades by the school's own names, ticked from its record", async () => {
    serveSchool(['PG', '1'])
    renderPage(PRINCIPAL)

    expect(await screen.findByLabelText('Playgroup')).toBeChecked()
    expect(screen.getByLabelText('Grade 1')).toBeChecked()
    expect(screen.getByLabelText('Grade 2')).not.toBeChecked()
    expect(screen.getAllByRole('checkbox')).toHaveLength(GRADE_LEVEL_OPTIONS.length)
    for (const option of GRADE_LEVEL_OPTIONS) expect(screen.getByLabelText(gradeLabel(i18n.getFixedT('en', 'settings'), option.value))).toBeInTheDocument()
    expect(screen.queryByText(/Early Childhood Development/)).not.toBeInTheDocument()
    expect(screen.getByText('2 of 20 picked')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith(`/schools/${SCHOOL}`)
  })

  it('offers a PABSON school its own early years, not Pre-K, Kindergarten or the reporting bands', async () => {
    tenant.archetype = 'PABSON'
    serveSchool(['PG', '1'])
    renderPage(PRINCIPAL)

    expect(await screen.findByLabelText('Playgroup')).toBeChecked()
    for (const hidden of ['PK', 'K', 'ECD', 'PPC']) {
      expect(screen.queryByLabelText(gradeLabel(i18n.getFixedT('en', 'settings'), hidden))).not.toBeInTheDocument()
    }
    expect(screen.getAllByRole('checkbox')).toHaveLength(16)
    expect(screen.getByText('2 of 16 picked')).toBeInTheDocument()
  })

  it('still shows a hidden grade a PABSON school already has', async () => {
    tenant.archetype = 'PABSON'
    serveSchool(['K', '1'])
    renderPage(PRINCIPAL)
    expect(await screen.findByLabelText(gradeLabel(i18n.getFixedT('en', 'settings'), 'K'))).toBeChecked()
  })

  it('keeps the reporting names behind a "How these are reported" button', async () => {
    serveSchool(['PG'])
    const { container } = renderPage(PRINCIPAL)

    const toggle = await screen.findByRole('button', { name: 'How these are reported' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Early Childhood Development')).not.toBeInTheDocument()

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const panel = document.getElementById(toggle.getAttribute('aria-controls')!)!
    expect(panel).toBeInTheDocument()
    const pg = within(panel).getByText('Playgroup').parentElement!
    expect(within(pg).getByText('Early Childhood Development')).toBeInTheDocument()
    expect(within(panel).getAllByText('Pre-Primary Class').length).toBeGreaterThan(0)
    expect(container.textContent).not.toMatch(/IEMIS|CEHRD|Ed-Fi|EarlyChildhoodDevelopment|→/)

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('saves the picked grades in catalog order, whatever the click order', async () => {
    serveSchool(['1'])
    mock(apiPatch).mockResolvedValue({ schoolId: SCHOOL, enabledGradeLevels: ['NUR', 'LKG', 'UKG', '1'] })
    renderPage(PRINCIPAL)

    fireEvent.click(await screen.findByLabelText('Upper KG'))
    fireEvent.click(screen.getByLabelText('Nursery'))
    fireEvent.click(screen.getByLabelText('Lower KG'))
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/grade-levels`, { enabledGradeLevels: ['NUR', 'LKG', 'UKG', '1'] }),
    )
    expect(toast.success).toHaveBeenCalledWith('Grade levels saved')
  })

  it('refuses to save an empty list without calling the server', async () => {
    serveSchool(['1'])
    renderPage(PRINCIPAL)

    fireEvent.click(await screen.findByLabelText('Grade 1'))
    const bar = screen.getByRole('region', { name: 'Unsaved changes' })
    expect(within(bar).getByText('Pick at least one grade before saving.')).toBeInTheDocument()
    fireEvent.click(within(bar).getByRole('button', { name: 'Save' }))

    expect(toast.error).toHaveBeenCalledWith('Pick at least one grade before saving.')
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('shows our own words, not the server text, when a save fails', async () => {
    serveSchool(['1'])
    mock(apiPatch).mockRejectedValue(
      Object.assign(new Error('Request failed'), { response: { status: 400, data: { statusCode: 400, message: 'enabledGradeLevels.0 must be one of IEMIS codes' } } }),
    )
    renderPage(PRINCIPAL)

    fireEvent.click(await screen.findByLabelText('Grade 2'))
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That change wasn't accepted. Check the values and try again."))
  })

  it('gives a teacher the no-access state', async () => {
    serveSchool(['PG', '1'])
    renderPage(TEACHER)
    expect(await screen.findByText(/You don't have access to this school's settings/)).toBeInTheDocument()
  })

  it('reads only for a principal the server refuses gradelevels:edit', async () => {
    serveSchool(['PG', '1'])
    renderPage(PRINCIPAL, { permissionsBySchool: { [SCHOOL]: ['students:view'] } })

    expect(await screen.findByText(/can see this school's grades but not change them/)).toBeInTheDocument()
    for (const box of screen.getAllByRole('checkbox')) expect(box).toBeDisabled()
    fireEvent.click(screen.getByLabelText('Grade 2'))
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument()
  })
})
