/**
 * Organization on a phone (S1, SH-02, SH-09): no table; authority and groups
 * first with the summary under them; one group per district with a More
 * menu, schools with their ID or "No school ID yet" and a badge only when not
 * open; schools with no district next; search; New school and Add district
 * in the bar's More menu.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import { i18n, initI18n } from '@edforge/i18n'
import { PERSONAS, schoolRow } from '@/test/personas'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, navigate: vi.fn(), tenantName: 'Kathmandu Valley Schools' as string | null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => state.navigate }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: state.user }) }))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({
    tenantName: state.tenantName,
    availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate', { code: '' }), schoolRow('westfield', { status: 'setup' })],
  }),
  useTenant: () => ({ archetype: 'PABSON' }),
}))
const node = (id: string, name: string, type: string, children: unknown[] = []) => ({ id, name, type, status: 'Active', children })
const HIERARCHY = {
  sea: node('sea-1', 'Education Board', 'stateEducationAgency', [
    node('lea-lal', 'Lalitpur', 'localEducationAgency', []),
    node('lea-ktm', 'Kathmandu', 'localEducationAgency', [node('school-sm', 'Scoggins Middle School', 'school'), node('school-gg', 'Golden Gate School', 'school')]),
  ]),
  educationServiceCenters: [],
  unassigned: [node('school-wh', 'Westfield High School', 'school')],
}
vi.mock('@/hooks/useEducationOrgs', () => ({
  edOrgKeys: { hierarchy: () => ['h'], leas: () => ['l'] },
  useOrganizationHierarchy: () => ({ data: HIERARCHY, isLoading: false, isError: false }),
  useStateEducationAgency: () => ({ data: undefined, isSuccess: true }),
  useNetworks: () => ({ data: { items: [] } }),
}))
vi.mock('@/services/education-org.service', () => ({ deleteLocalEducationAgency: vi.fn() }))
vi.mock('@/components/settings/SEASetupForm', () => ({ SEASetupForm: () => null }))
vi.mock('@/components/settings/LEAForm', () => ({ LEAForm: (p: { mode: string }) => <div role="dialog" aria-label={`lea-${p.mode}`} /> }))
vi.mock('@/components/settings/OrgGroupsList', () => ({ OrgGroupsList: () => <p>groups</p> }))

import OrganizationSettingsPage from '../../organization'

function renderPage(user: UserIdentity = PERSONAS.orgAdmin) {
  state.user = user
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <OrganizationSettingsPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
  state.tenantName = 'Kathmandu Valley Schools'
  setPhone()
})

afterEach(() => resetViewport())

describe('Organization — phone', () => {
  it('renders no table, and puts the authority and groups first with the summary', () => {
    renderPage()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Education authority/ })).toHaveTextContent('Not set up')
    expect(screen.getByRole('button', { name: /Groups/ })).toHaveTextContent('None yet')
    expect(screen.getByText('Kathmandu Valley Schools · 3 schools in 2 districts')).toBeInTheDocument()
  })

  it('starts the summary with the count when the tenant name is empty (SH-09)', () => {
    state.tenantName = ''
    renderPage()
    expect(screen.getByText('3 schools in 2 districts')).toBeInTheDocument()
  })

  it('lists districts with schools, then No district, then empty districts last', () => {
    renderPage()
    const headers = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headers).toEqual(['Kathmandu · 2', 'No district · 1', 'Lalitpur · 0'])
  })

  it('shows the school ID, "No school ID yet", and a badge only when not open', () => {
    renderPage()
    const scoggins = screen.getByRole('link', { name: /Scoggins Middle School/ })
    expect(scoggins).toHaveTextContent(/School ID/)
    expect(screen.getByRole('link', { name: /Golden Gate School/ })).toHaveTextContent('No school ID yet')
    expect(screen.getByRole('link', { name: /Westfield High School/ })).toHaveTextContent('Setting up')
    expect(scoggins).not.toHaveTextContent('Active')
    fireEvent.click(scoggins)
    expect(state.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/settings/organization/schools/$schoolId', params: { schoolId: 'school-sm' } }))
  })

  it('search narrows the list', () => {
    renderPage()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'golden' } })
    return waitFor(() => {
      expect(screen.queryByRole('link', { name: /Scoggins/ })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Golden Gate School/ })).toBeInTheDocument()
    })
  })

  it('Add district sits in the bar’s More menu', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Add to the organization' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add District' }))
    expect(screen.getByRole('dialog', { name: 'lea-create' })).toBeInTheDocument()
  })

  it('is for organization admins only', () => {
    renderPage(PERSONAS.principal)
    expect(screen.getByText('Only organization admins can open Organization.')).toBeInTheDocument()
  })
})
