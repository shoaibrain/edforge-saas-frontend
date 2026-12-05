/**
 * Your profile (SS3): the address follows the archetype, District and Ward
 * wait for BA4, only changed fields are sent, the photo waits for BA5, the
 * account ID is copied rather than shown, and two-step comes from Cognito.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import type { UserResponseDto } from '@/services/users.service'
import { resetPendingBackendForTest } from '@/lib/settings/pending-backend'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  profile: null as UserResponseDto | null,
  archetype: 'PABSON' as string,
  mfaOn: false,
}))
const updateUser = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: state.user }),
}))
vi.mock('@/hooks/useCurrentUserAvatar', () => ({
  useCurrentUserProfile: () => ({ data: state.profile, isLoading: false, isError: false, refetch: vi.fn() }),
  userAvatarSrc: () => undefined,
}))
vi.mock('@/hooks/useMfa', () => ({
  useMfaPreference: () => ({ isSuccess: true, data: { enabled: state.mfaOn ? ['TOTP'] : [] } }),
  isTotpOn: (p: { enabled: string[] }) => p.enabled.includes('TOTP'),
}))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate')] }),
  useTenant: () => ({ archetype: state.archetype }),
}))
vi.mock('@/services/users.service', () => ({ usersService: { updateUser } }))

import AccountPage from '../account'

function profileOf(user: UserIdentity, overrides: Partial<UserResponseDto> = {}): UserResponseDto {
  const [firstName, lastName] = user.name.split(' ')
  return {
    userId: user.id,
    email: user.email,
    firstName,
    lastName,
    displayName: '',
    phone: '+977 98 0000 0000',
    globalRole: user.globalRole,
    status: 'active',
    address: { street: 'Lazimpat', street2: 'Flat 2', city: 'Kathmandu Metropolitan City', state: 'Bagmati', postalCode: '', country: 'NP' },
    lastLoginAt: '2026-11-22T09:23:00.000Z',
    createdAt: '2026-05-07T00:00:00.000Z',
    updatedAt: '2026-11-22T09:23:00.000Z',
    ...overrides,
  }
}

function renderPage(user: UserIdentity, profile = profileOf(user)) {
  state.user = user
  state.profile = profile
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <AccountPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  resetPendingBackendForTest()
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
  await i18n.changeLanguage('en')
  state.archetype = 'PABSON'
  state.mfaOn = false
  updateUser.mockResolvedValue({})
})

describe('Your profile', () => {
  it('says admins can see it too, never "only you"', () => {
    renderPage(PERSONAS.teacher)
    expect(screen.getByText(/You and your organization's admins can see this/)).toBeInTheDocument()
    expect(screen.queryByText(/only you/i)).not.toBeInTheDocument()
  })

  it('PABSON: Province, Municipality and Street or tole; District and Ward wait on the backend', () => {
    renderPage(PERSONAS.orgAdmin)
    expect(screen.getByLabelText('Province')).toHaveTextContent('Bagmati Province')
    expect(screen.getByLabelText('Municipality')).toHaveValue('Kathmandu Metropolitan City')
    expect(screen.getByLabelText('Street or tole')).toHaveValue('Lazimpat')
    expect(screen.getByLabelText('District')).toBeDisabled()
    expect(screen.getByLabelText('Ward')).toBeDisabled()
    expect(document.querySelectorAll('[data-pending-backend="BA4"]')).toHaveLength(2)
    expect(screen.queryByLabelText(/Postal code/)).not.toBeInTheDocument()
  })

  it('PABSON: maps the fields one to one and packs nothing into street2', async () => {
    const user = userEvent.setup()
    renderPage(PERSONAS.orgAdmin)
    await user.clear(screen.getByLabelText('Street or tole'))
    await user.type(screen.getByLabelText('Street or tole'), 'Baluwatar')
    await user.click(screen.getByLabelText('Province'))
    await user.click(screen.getByRole('option', { name: 'Gandaki Province' }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1))
    expect(updateUser).toHaveBeenCalledWith(PERSONAS.orgAdmin.id, {
      address: { street: 'Baluwatar', street2: 'Flat 2', city: 'Kathmandu Metropolitan City', state: 'Gandaki', postalCode: '', country: 'NP' },
    })
  })

  it('GENERIC: street, city, state, postal code and country; no ward or district', () => {
    state.archetype = 'GENERIC'
    renderPage(PERSONAS.genericOrgAdmin, profileOf(PERSONAS.genericOrgAdmin, { address: { street: '12 Elm St', city: 'Springfield', state: 'IL', postalCode: '62701', country: 'US' } }))
    expect(screen.getByLabelText('Street')).toHaveValue('12 Elm St')
    expect(screen.getByLabelText('State or region')).toHaveValue('IL')
    expect(screen.getByLabelText('Postal Code')).toHaveValue('62701')
    expect(screen.getByLabelText('Country')).toHaveTextContent('United States')
    expect(screen.queryByLabelText('Ward')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('District')).not.toBeInTheDocument()
  })

  it('when the archetype can’t be read, uses labels true for both layouts on the same fields', async () => {
    state.archetype = undefined as unknown as string
    const user = userEvent.setup()
    renderPage(PERSONAS.principal)
    expect(screen.getByLabelText('Street')).toHaveValue('Lazimpat')
    expect(screen.getByLabelText('City or municipality')).toHaveValue('Kathmandu Metropolitan City')
    expect(screen.getByLabelText('State or province')).toHaveValue('Bagmati')
    expect(screen.queryByLabelText('Postal Code')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Ward')).not.toBeInTheDocument()
    await user.clear(screen.getByLabelText('Street'))
    await user.type(screen.getByLabelText('Street'), 'Baluwatar')
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith(PERSONAS.principal.id, {
        address: { street: 'Baluwatar', street2: 'Flat 2', city: 'Kathmandu Metropolitan City', state: 'Bagmati', postalCode: '', country: 'NP' },
      }),
    )
  })

  it('saves a name written in Nepali', async () => {
    const user = userEvent.setup()
    renderPage(PERSONAS.teacher, profileOf(PERSONAS.teacher, { firstName: 'सीता', lastName: 'गुरुङ' }))
    await user.clear(screen.getByLabelText(/Phone|Mobile/))
    await user.type(screen.getByLabelText(/Phone|Mobile/), '+977 98 1111 2222')
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(PERSONAS.teacher.id, { phone: '+977 98 1111 2222' }))
  })

  it('sends only what changed', async () => {
    const user = userEvent.setup()
    renderPage(PERSONAS.teacher)
    await user.type(screen.getByLabelText('Display Name'), 'Bikash R.')
    expect(screen.getByText('Everyone will see you as Bikash R..')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('region', { name: 'Unsaved changes' })).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith(PERSONAS.teacher.id, { displayName: 'Bikash R.' }))
  })

  it('email is read-only; a standard user is told an admin changes it', () => {
    renderPage(PERSONAS.teacher)
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly')
    expect(screen.getByText('How you sign in. Ask an organization admin if it needs to change.')).toBeInTheDocument()
  })

  it('Change photo is disabled and waits on the backend', () => {
    renderPage(PERSONAS.teacher)
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeDisabled()
    expect(document.querySelector('[data-pending-backend="BA5"]')).not.toBeNull()
  })

  it('never shows the account ID, and copies it for support', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderPage(PERSONAS.teacher)
    expect(screen.queryByText(PERSONAS.teacher.id)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Copy account ID for support' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(PERSONAS.teacher.id))
  })

  it('reads two-step from Cognito and links to turn it on', () => {
    renderPage(PERSONAS.teacher, profileOf(PERSONAS.teacher, { mfaEnabled: true }))
    expect(screen.getByRole('link', { name: 'Off · Turn on' })).toHaveAttribute('href', '/settings/security')
  })

  it('lists roles in words with their schools', () => {
    renderPage(PERSONAS.teacherAndParent)
    const rail = screen.getByRole('complementary', { name: 'How others see you' })
    expect(within(rail).getByText('Teacher')).toBeInTheDocument()
    expect(within(rail).getByText(SCHOOLS.scoggins.name)).toBeInTheDocument()
    expect(within(rail).getByText('Parent')).toBeInTheDocument()
  })
})
