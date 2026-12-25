/**
 * Active-school resolution integration test.
 *
 * Mounts the real ShellProvider (with tenantService mocked) and asserts the
 * bootstrap precedence: same-tab session context → server default school →
 * last explicitly-used school → first school in the list; plus the
 * isBootstrapping gate that holds until resolution completes.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

await vi.hoisted(async () => {
  const { tenantHash } = await import('@edforge/config/tenant-hash')
  vi.stubEnv('PUBLIC_INTERNAL_TENANT_HASHES', tenantHash('tenant-1'))
})
const serverAnswer = vi.hoisted(() => vi.fn<() => Promise<Record<string, boolean>>>())
vi.mock('@edforge/api-client/features', async (original) => ({
  ...(await original<object>()),
  featureSwitchesQuery: () => ({ queryKey: ['featureSwitches'], queryFn: serverAnswer, retry: false }),
}))
vi.mock('../../services/tenant.service', () => ({
  tenantService: {
    getCurrentUser: vi.fn(),
    getMyPermissions: vi.fn(),
    getTenant: vi.fn(),
    getSchools: vi.fn(),
    getWorkspaceSettings: vi.fn(),
    getMyWorkspaceSettings: vi.fn(),
    getSchoolConfiguration: vi.fn(),
  },
  mapApiAcademicYear: vi.fn(),
}))
vi.mock('../../services/home.service', () => ({
  currentAcademicYearKey: (schoolId: string) => ['currentAcademicYear', schoolId],
  getCurrentAcademicYear: vi.fn().mockResolvedValue(null),
}))
vi.mock('../query-client', () => ({
  armSchoolTransitionErrorToast: vi.fn(),
}))

import { useContext } from 'react'
import { ABACContext, usePermission } from '@edforge/abac'
import { ShellProvider, useShell } from '../shell-context'
import { tenantService } from '../../services/tenant.service'
import { useOnboardingRequired } from '../../hooks/useOnboardingRequired'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore, setSchoolSessionOwner, getSchoolSessionOwner } from '../../stores/app.store'

const USER_ID = 'user-1'

const SCHOOLS = [
  { id: 's-alpha', name: 'Alpha School', code: 'AL1', status: 'active' },
  { id: 's-beta', name: 'Beta School', code: 'BE1', status: 'active' },
  { id: 's-gamma', name: 'Gamma School', code: 'GA1', status: 'active' },
]

function mockServices({ defaultSchoolId }: { defaultSchoolId?: string } = {}) {
  vi.mocked(tenantService.getCurrentUser).mockResolvedValue({
    id: USER_ID,
    email: 'admin@example.com',
    firstName: 'Ada',
    lastName: 'Admin',
    displayName: 'Ada',
    tenantId: 'tenant-1',
    tenantName: 'Tenant One',
    globalRole: 'TenantAdmin',
    assignments: [],
    defaultSchoolId,
    createdAt: '',
    updatedAt: '',
  } as never)
  vi.mocked(tenantService.getMyPermissions).mockResolvedValue({ userId: USER_ID, globalRole: 'TenantAdmin', isFullAccess: true, schools: [], schoolPermissions: [] })
  vi.mocked(tenantService.getTenant).mockResolvedValue({ id: 'tenant-1', name: 'Tenant One' } as never)
  vi.mocked(tenantService.getSchools).mockResolvedValue(SCHOOLS as never)
  vi.mocked(tenantService.getWorkspaceSettings).mockResolvedValue({ regional: null } as never)
  vi.mocked(tenantService.getMyWorkspaceSettings).mockResolvedValue({ regional: null } as never)
  vi.mocked(tenantService.getSchoolConfiguration).mockResolvedValue(null as never)
}

function seedAuthenticatedUser() {
  useAuthStore.setState({
    user: {
      id: USER_ID,
      email: 'admin@example.com',
      name: 'Ada Admin',
      tenantId: 'tenant-1',
      globalRole: 'TenantAdmin',
      assignments: {},
    } as never,
    isAuthenticated: true,
    isLoading: false,
    // ShellProvider calls initializeAuth on mount — keep it inert
    initializeAuth: async () => {},
  } as never)
}

function Probe() {
  const { activeSchoolId, isBootstrapping, resolvedSettings } = useShell()
  return (
    <div>
      <span data-testid="school">{activeSchoolId ?? 'none'}</span>
      <span data-testid="bootstrapping">{String(isBootstrapping)}</span>
      <span data-testid="currency">{resolvedSettings.currency}</span>
      <span data-testid="onboarding-loading">{String(useOnboardingRequired().isLoading)}</span>
    </div>
  )
}

function renderShell(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={client}>
      <ShellProvider>
        <Probe />
      </ShellProvider>
    </QueryClientProvider>
  )
}

async function waitForResolution() {
  await waitFor(() => {
    expect(screen.getByTestId('bootstrapping').textContent).toBe('false')
  })
}

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  serverAnswer.mockResolvedValue({})
  document.cookie = 'edforge-app=; path=/; max-age=0'
  sessionStorage.clear()
  localStorage.clear()
  useAppStore.setState({ activeSchoolId: null, activeSchoolStatus: null, isSchoolTransitioning: false })
  seedAuthenticatedUser()
})

describe('the gate after bootstrap', () => {
  // A refetch on reconnect puts a read that failed back to pending. The gate must not close on it:
  // that takes every page off the screen, with whatever it was holding.
  it.each(['getCurrentUser', 'getMyPermissions', 'getTenant', 'getWorkspaceSettings'] as const)('stays open while a failed %s is tried again', async (read) => {
    mockServices()
    vi.mocked(tenantService.getWorkspaceSettings).mockResolvedValue({ regional: { defaultCurrency: 'USD' } } as never)
    vi.mocked(tenantService[read]).mockRejectedValue(new Error('down'))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderShell(client)
    await waitForResolution()
    vi.mocked(tenantService[read]).mockReturnValue(new Promise<never>(() => {}))
    act(() => {
      void client.refetchQueries({ type: 'active' })
    })
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(screen.getByTestId('bootstrapping').textContent).toBe('false')
    // The layout also holds its loader on this one.
    expect(screen.getByTestId('onboarding-loading').textContent).toBe('false')
  })
})

describe('active-school resolution at bootstrap', () => {
  it('fresh context: the server default school wins over list order', async () => {
    mockServices({ defaultSchoolId: 's-beta' })
    renderShell()
    expect(screen.getByTestId('bootstrapping').textContent).toBe('true')
    await waitForResolution()
    expect(screen.getByTestId('school').textContent).toBe('s-beta')
    expect(getSchoolSessionOwner()).toBe(USER_ID)
  })

  it('fresh context: an invalid default falls through to the last explicitly-used school', async () => {
    localStorage.setItem(`edforge-active-school-${USER_ID}`, 's-gamma')
    mockServices({ defaultSchoolId: 's-deleted' })
    renderShell()
    await waitForResolution()
    expect(screen.getByTestId('school').textContent).toBe('s-gamma')
  })

  it('fresh context: with no default and no last-used, the first school wins', async () => {
    mockServices()
    renderShell()
    await waitForResolution()
    expect(screen.getByTestId('school').textContent).toBe('s-alpha')
  })

  it('same-tab reload: a valid persisted school with a matching session marker is kept over the default', async () => {
    setSchoolSessionOwner(USER_ID)
    useAppStore.setState({ activeSchoolId: 's-gamma' })
    mockServices({ defaultSchoolId: 's-beta' })
    renderShell()
    await waitForResolution()
    expect(screen.getByTestId('school').textContent).toBe('s-gamma')
  })

  it("another user's session marker forces fresh resolution (no cross-user leakage)", async () => {
    setSchoolSessionOwner('someone-else')
    useAppStore.setState({ activeSchoolId: 's-gamma' })
    mockServices({ defaultSchoolId: 's-beta' })
    renderShell()
    await waitForResolution()
    expect(screen.getByTestId('school').textContent).toBe('s-beta')
    expect(getSchoolSessionOwner()).toBe(USER_ID)
  })

  it('auto-select does not overwrite the last-used record', async () => {
    localStorage.setItem(`edforge-active-school-${USER_ID}`, 's-gamma')
    mockServices({ defaultSchoolId: 's-beta' })
    renderShell()
    await waitForResolution()
    expect(screen.getByTestId('school').textContent).toBe('s-beta')
    expect(localStorage.getItem(`edforge-active-school-${USER_ID}`)).toBe('s-gamma')
  })

  it('explicit setActiveSchool records last-used', async () => {
    mockServices({ defaultSchoolId: 's-beta' })

    function Switcher() {
      const { setActiveSchool } = useShell()
      return <button onClick={() => setActiveSchool('s-gamma')}>switch</button>
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ShellProvider>
          <Probe />
          <Switcher />
        </ShellProvider>
      </QueryClientProvider>
    )
    await waitForResolution()
    act(() => screen.getByText('switch').click())
    await waitFor(() => {
      expect(localStorage.getItem(`edforge-active-school-${USER_ID}`)).toBe('s-gamma')
    })
  })
})

describe('settings readiness in the bootstrap gate (currency-flash fix)', () => {
  it('admin: gate holds until the workspace-settings query settles', async () => {
    mockServices({ defaultSchoolId: 's-beta' })
    let resolveSettings!: (v: unknown) => void
    vi.mocked(tenantService.getWorkspaceSettings).mockImplementation(
      () => new Promise((resolve) => { resolveSettings = resolve }) as never
    )
    renderShell()

    // Everything else resolves, but settings are still pending — gate stays up
    await waitFor(() => {
      expect(screen.getByTestId('school').textContent).toBe('s-beta')
    })
    expect(screen.getByTestId('bootstrapping').textContent).toBe('true')

    resolveSettings({ regional: { defaultCurrency: 'NPR' } })
    await waitForResolution()
    expect(screen.getByTestId('currency').textContent).toBe('NPR')
  })

  it('admin: a settings fetch error settles the gate (degrade to defaults, no hang)', async () => {
    mockServices({ defaultSchoolId: 's-beta' })
    vi.mocked(tenantService.getWorkspaceSettings).mockRejectedValue(new Error('500') as never)
    renderShell()
    await waitForResolution()
    expect(screen.getByTestId('currency').textContent).toBe('USD')
  })

  it('non-admin: regional settings resolve via /tenants/my/settings (currency is not USD-forever)', async () => {
    mockServices()
    vi.mocked(tenantService.getCurrentUser).mockResolvedValue({
      id: USER_ID,
      email: 'parent@example.com',
      displayName: 'Pat',
      tenantId: 'tenant-1',
      tenantName: 'Tenant One',
      globalRole: 'StandardUser',
      assignments: [{ schoolId: 's-alpha', schoolName: 'Alpha School', role: 'Parent' }],
      createdAt: '',
      updatedAt: '',
    } as never)
    vi.mocked(tenantService.getMyWorkspaceSettings).mockResolvedValue({
      regional: { defaultCurrency: 'NPR', defaultLocale: 'ne-NP' },
    } as never)
    useAuthStore.setState({
      user: {
        id: USER_ID,
        email: 'parent@example.com',
        name: 'Pat Parent',
        tenantId: 'tenant-1',
        globalRole: 'StandardUser',
        assignments: { 's-alpha': 'Parent' },
      } as never,
      isAuthenticated: true,
      isLoading: false,
      initializeAuth: async () => {},
    } as never)

    renderShell()
    await waitForResolution()
    expect(screen.getByTestId('currency').textContent).toBe('NPR')
    expect(tenantService.getWorkspaceSettings).not.toHaveBeenCalled()
  })
})

describe('server permissions in the ABAC context', () => {
  function seedTeacher() {
    vi.mocked(tenantService.getCurrentUser).mockResolvedValue({
      id: USER_ID,
      email: 'teacher@example.com',
      displayName: 'Tam',
      tenantId: 'tenant-1',
      tenantName: 'Tenant One',
      globalRole: 'StandardUser',
      assignments: [
        { schoolId: 's-alpha', schoolName: 'Alpha School', role: 'Teacher' },
        { schoolId: 's-beta', schoolName: 'Beta School', role: 'Teacher' },
      ],
      createdAt: '',
      updatedAt: '',
    } as never)
    useAuthStore.setState({
      user: {
        id: USER_ID,
        email: 'teacher@example.com',
        name: 'Tam Teacher',
        tenantId: 'tenant-1',
        globalRole: 'StandardUser',
        assignments: { 's-alpha': 'Teacher', 's-beta': 'Teacher' },
      } as never,
      isAuthenticated: true,
      isLoading: false,
      initializeAuth: async () => {},
    } as never)
  }

  const teacherSet = (permissions: string[]) => ({
    userId: USER_ID,
    globalRole: 'StandardUser',
    isFullAccess: false,
    schools: [{ schoolId: 's-alpha', roles: ['Teacher' as const], permissions }],
    schoolPermissions: [],
  })

  function Gates() {
    const { isBootstrapping, setActiveSchool } = useShell()
    const canAdmit = usePermission('create', 'students')
    const canSeeStudents = usePermission('view', 'students')
    return (
      <div>
        <span data-testid="bootstrapping">{String(isBootstrapping)}</span>
        <span data-testid="admit">{String(canAdmit)}</span>
        <span data-testid="students">{String(canSeeStudents)}</span>
        <button onClick={() => setActiveSchool('s-beta')}>switch</button>
      </div>
    )
  }

  function renderGates() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ShellProvider>
          <Gates />
        </ShellProvider>
      </QueryClientProvider>
    )
  }

  it('holds the gate until the set arrives, then follows it over the static matrix', async () => {
    mockServices({ defaultSchoolId: 's-alpha' })
    seedTeacher()
    let resolveSet!: (v: unknown) => void
    vi.mocked(tenantService.getMyPermissions).mockImplementation(() => new Promise((resolve) => { resolveSet = resolve }) as never)
    renderGates()
    await waitFor(() => expect(tenantService.getSchools).toHaveBeenCalled())
    expect(screen.getByTestId('bootstrapping').textContent).toBe('true')

    resolveSet(teacherSet(['students:view', 'students:create']))
    await waitForResolution()
    expect(screen.getByTestId('admit').textContent).toBe('true')
    expect(screen.getByTestId('students').textContent).toBe('true')
  })

  it('a failed read settles the gate and leaves the static matrix in charge', async () => {
    mockServices({ defaultSchoolId: 's-alpha' })
    seedTeacher()
    vi.mocked(tenantService.getMyPermissions).mockRejectedValue(new Error('500'))
    renderGates()
    await waitForResolution()
    expect(screen.getByTestId('admit').textContent).toBe('false')
    expect(screen.getByTestId('students').textContent).toBe('true')
  })

  it('reads the set once per session and again on a school switch', async () => {
    mockServices({ defaultSchoolId: 's-alpha' })
    seedTeacher()
    vi.mocked(tenantService.getMyPermissions).mockResolvedValue(teacherSet(['students:view']))
    renderGates()
    await waitForResolution()
    expect(tenantService.getMyPermissions).toHaveBeenCalledTimes(1)

    act(() => screen.getByText('switch').click())
    await waitFor(() => expect(tenantService.getMyPermissions).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('students').textContent).toBe('false')
  })
})

describe("the server's switches reach the flag hooks", () => {
  function Switches() {
    const switches = useContext(ABACContext)?.serverSwitches
    return <span data-testid="switches">{switches ? JSON.stringify(switches) : 'unknown'}</span>
  }
  async function renderSwitches() {
    mockServices()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ShellProvider>
          <Switches />
        </ShellProvider>
      </QueryClientProvider>
    )
    await waitFor(() => expect(serverAnswer).toHaveBeenCalled())
  }
  const shown = () => screen.getByTestId('switches').textContent

  it('never asks for a school the build does not list', async () => {
    mockServices()
    const unlisted = await vi.mocked(tenantService.getCurrentUser)()
    vi.mocked(tenantService.getCurrentUser).mockResolvedValue({ ...unlisted, tenantId: 'tenant-2' })
    useAuthStore.setState({ user: { ...useAuthStore.getState().user!, tenantId: 'tenant-2' } })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ShellProvider>
          <Switches />
        </ShellProvider>
      </QueryClientProvider>
    )
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(serverAnswer).not.toHaveBeenCalled()
    expect(shown()).toBe('unknown')
  })

  it.each([true, false])('passes the answer on: %s', async (on) => {
    serverAnswer.mockResolvedValue({ acadRollNumbers: on })
    await renderSwitches()
    await waitFor(() => expect(shown()).toBe(JSON.stringify({ acadRollNumbers: on })))
  })

  it('knows nothing while the answer is loading', async () => {
    serverAnswer.mockReturnValue(new Promise(() => {}))
    await renderSwitches()
    expect(shown()).toBe('unknown')
  })

  it('knows nothing when the request fails', async () => {
    serverAnswer.mockRejectedValue(new Error('down'))
    await renderSwitches()
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(shown()).toBe('unknown')
  })
})
