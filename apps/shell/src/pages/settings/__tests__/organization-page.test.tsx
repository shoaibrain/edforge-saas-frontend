/**
 * Organization (SS7): schools grouped by district in the tenant's words,
 * admins only, no "schools without a district" warning, and a delete that
 * says how many schools stay linked.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, schoolRow } from '@/test/personas'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, archetype: 'PABSON', tenantName: 'Kathmandu Valley Schools' as string | null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => <a href={to} className={className}>{children}</a>,
  useSearch: () => ({}),
  useNavigate: () => vi.fn(),
}))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: state.user }) }))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({
    tenantName: state.tenantName,
    availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate'), schoolRow('westfield', { status: 'setup' })],
  }),
  useTenant: () => ({ archetype: state.archetype }),
}))
const node = (id: string, name: string, type: string, children: unknown[] = []) => ({ id, name, type, status: 'Active', children })
const HIERARCHY = {
  sea: node('sea-1', 'Education Board', 'stateEducationAgency', [
    node('lea-ktm', 'Kathmandu', 'localEducationAgency', [node('school-sm', 'Scoggins Middle School', 'school'), node('school-gg', 'Golden Gate School', 'school')]),
    node('lea-lal', 'Lalitpur', 'localEducationAgency', []),
  ]),
  educationServiceCenters: [],
  unassigned: [node('school-wh', 'Westfield High School', 'school')],
}
vi.mock('@/hooks/useEducationOrgs', () => ({
  edOrgKeys: { hierarchy: () => ['h'], leas: () => ['l'] },
  useOrganizationHierarchy: () => ({ data: HIERARCHY, isLoading: false, isError: false }),
  useStateEducationAgency: () => ({ data: { id: 'sea-1', nameOfInstitution: 'Education Board', stateEducationAgencyId: 363880 } }),
}))
const deleteLea = vi.hoisted(() => vi.fn())
vi.mock('@/services/education-org.service', () => ({ deleteLocalEducationAgency: deleteLea }))
vi.mock('@/components/settings/SEASetupForm', () => ({ SEASetupForm: () => null }))
vi.mock('@/components/settings/LEAForm', () => ({ LEAForm: (p: { mode: string }) => <div role="dialog" aria-label={`lea-${p.mode}`} /> }))
vi.mock('@/components/settings/OrgGroupsList', () => ({ OrgGroupsList: () => <p>groups</p> }))
vi.mock('@/components/settings/QuickSchoolReassign', () => ({ QuickSchoolReassign: () => null }))

import OrganizationSettingsPage from '../organization'
import { groupSchools } from '@/lib/settings/organization'

function renderPage(user: UserIdentity) {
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
  state.archetype = 'PABSON'
  state.tenantName = 'Kathmandu Valley Schools'
  deleteLea.mockResolvedValue(undefined)
})

describe('Organization', () => {
  it('groups schools by district, then the ones with none, then empty districts (SH-09)', () => {
    const { groups } = groupSchools(HIERARCHY as never, [])
    expect(groups.map((g) => [g.name, g.schools.length])).toEqual([['Kathmandu', 2], ['', 1], ['Lalitpur', 0]])
  })

  it('lists every school from GET /schools, grouped by district, and none disappears (W2)', () => {
    const { groups, districtNotReturned } = groupSchools(HIERARCHY as never, [
      { id: 'school-sm', name: 'Scoggins Middle School', localEducationAgencyId: 'lea-ktm' },
      { id: 'school-hm', name: 'Himalayan Model School', localEducationAgencyId: 'lea-lal' },
      { id: 'school-lp', name: 'Lili-A Model School', localEducationAgencyId: 'lea-gone' },
      { id: 'school-nn', name: 'New Horizon School' },
    ])
    expect(groups.map((g) => [g.name, g.schools.map((s) => s.name)])).toEqual([
      ['Kathmandu', ['Golden Gate School', 'Scoggins Middle School']],
      ['Lalitpur', ['Himalayan Model School']],
      ['', ['Lili-A Model School', 'New Horizon School', 'Westfield High School']],
    ])
    expect(districtNotReturned).toBe(1)
  })

  it('drops a deleted (Inactive) district with no schools, and keeps one that still has schools, marked inactive', () => {
    const tree = {
      sea: node('sea-1', 'Education Board', 'stateEducationAgency', [
        { ...node('lea-ktm', 'Kathmandu', 'localEducationAgency', [node('school-sm', 'Scoggins Middle School', 'school')]), status: 'Inactive' },
        { ...node('lea-lal', 'Lalitpur', 'localEducationAgency', []), status: 'Inactive' },
        node('lea-bkt', 'Bhaktapur', 'localEducationAgency', []),
      ]),
      educationServiceCenters: [],
      unassigned: [],
    }
    expect(groupSchools(tree as never, []).groups.map((g) => [g.name, g.active])).toEqual([['Kathmandu', false], ['Bhaktapur', true]])
  })

  it('shows the groups in the tenant’s words, with no "without a district" warning', () => {
    renderPage(PERSONAS.orgAdmin)
    expect(screen.getByText(/3 schools in 2 districts/)).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: /Kathmandu\s*2 schools/ })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: /No district\s*1 school/ })).toBeInTheDocument()
    expect(screen.queryByText(/have no district|Reports to the education authority group/)).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Education authority' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Westfield/ })).toHaveTextContent('Setting up')
  })

  it('reads the Ed-Fi words for a GENERIC tenant', () => {
    state.archetype = 'GENERIC'
    renderPage(PERSONAS.genericOrgAdmin)
    expect(screen.getByRole('button', { name: 'Local education agency' })).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'State education agency' })).toBeInTheDocument()
  })

  it('is for organization admins only', () => {
    renderPage(PERSONAS.principal)
    expect(screen.getByText('Only organization admins can open Organization.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'District' })).not.toBeInTheDocument()
  })

  it('warns how many schools stay linked, and asks for the name', async () => {
    renderPage(PERSONAS.orgAdmin)
    const group = screen.getByRole('rowheader', { name: /Kathmandu/ }).closest('tr')!
    fireEvent.click(within(group).getByRole('button', { name: 'Delete Kathmandu' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/its 2 schools stay linked to it/)).toBeInTheDocument()
    const remove = within(dialog).getByRole('button', { name: 'Delete' })
    expect(remove).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Kathmandu' } })
    fireEvent.click(remove)
    await waitFor(() => expect(deleteLea).toHaveBeenCalledWith('lea-ktm'))
  })

  it('forgets the typed name when the delete is cancelled', async () => {
    renderPage(PERSONAS.orgAdmin)
    const group = () => screen.getByRole('rowheader', { name: /Kathmandu/ }).closest('tr')!
    fireEvent.click(within(group()).getByRole('button', { name: 'Delete Kathmandu' }))
    let dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Kathmandu' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(within(group()).getByRole('button', { name: 'Delete Kathmandu' }))
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeDisabled()
  })

  it('names the school in each row action, and offers "add to" for schools with no district', () => {
    renderPage(PERSONAS.orgAdmin)
    expect(screen.getByRole('button', { name: 'Move Scoggins Middle School to another district' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Westfield High School to a district' })).toBeInTheDocument()
  })

  it('opens the district form from + District', () => {
    renderPage(PERSONAS.orgAdmin)
    fireEvent.click(screen.getByRole('button', { name: 'District' }))
    expect(screen.getByRole('dialog', { name: 'lea-create' })).toBeInTheDocument()
  })

  it('starts the summary with the count, not a stray dot, when the organization name has not loaded', () => {
    state.tenantName = null
    renderPage(PERSONAS.orgAdmin)
    const summary = screen.getByText(/schools in/)
    expect(summary.textContent?.startsWith('3 schools')).toBe(true)
  })
})
