/** Your organization on a phone with no schools yet: the shared empty state, as the desktop's card (S13-09). */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { PERSONAS } from '@/test/personas'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (s: (x: unknown) => unknown) => s({ user: PERSONAS.orgAdmin }) }))
vi.mock('@/lib/shell-context', () => ({ useShell: () => ({ tenantName: 'Org', availableSchools: [] }), useTenant: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@/hooks/useEducationOrgs', () => ({
  useOrganizationHierarchy: () => ({ data: { sea: null, educationServiceCenters: [], unassigned: [] }, isLoading: false, isError: false }),
  useStateEducationAgency: () => ({ data: undefined }),
  useNetworks: () => ({ data: { items: [] } }),
}))
vi.mock('@/components/settings/SEASetupForm', () => ({ SEASetupForm: () => null }))
vi.mock('@/components/settings/LEAForm', () => ({ LEAForm: () => null }))
vi.mock('@/components/settings/OrgGroupsList', () => ({ OrgGroupsList: () => null }))
vi.mock('@/components/settings/ArchivedSchools', () => ({ ArchivedSchools: () => null }))
vi.mock('@/components/settings/DeleteDistrictDialog', () => ({ DeleteDistrictDialog: () => null }))
vi.mock('../shared', async (orig) => ({ ...(await orig<object>()), useSettingsBack: () => undefined }))

import { PhoneOrganization } from '../PhoneOrganization'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('phone organization, no schools', () => {
  it('shows the empty state with its title and line, not a bare paragraph', () => {
    render(<PhoneOrganization />)
    expect(screen.getByRole('heading', { name: 'No schools yet.' })).toBeInTheDocument()
    expect(screen.getByText('Add the first school with New school.')).toBeInTheDocument()
  })
})
