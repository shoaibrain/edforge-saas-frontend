/**
 * Every seedable role has a Home (S9-07): staff get the one Today at every width,
 * staff with no school Today's no-school frame, students their portal,
 * parents the widget layout. The roles are e2e's E2E_ROLES.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { E2E_ROLES } from '../../../../../e2e/fixtures/role-data.mjs'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import HomePage from '../HomePage'

const layout = vi.hoisted(() => ({ value: 'desktop' as 'phone' | 'tablet' | 'desktop' }))

vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<object>()), useBreakpoint: () => layout.value }))
vi.mock('../../lib/shell-context', () => ({ useOptionalShell: () => null }))
vi.mock('../../components/today/TodayPage', () => ({
  TodayPage: () => <div data-home="today" />,
}))
vi.mock('../../components/today/WideToday', () => ({
  NoSchoolToday: ({ persona }: { persona: string }) => <div data-home="no-school-today">{persona}</div>,
}))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Navigate: ({ to }: { to: string }) => <div data-home="student-portal">{to}</div>,
}))
vi.mock('../../components/dynamic-page', () => ({
  DynamicPageLayout: () => <div data-home="portal" />,
  GreetingHeader: () => null,
  QuickActionsWidget: () => null,
}))

const SCHOOL = 'school-1'

function signIn(role: string, schoolId: string | null = SCHOOL) {
  const tenantAdmin = role === 'TenantAdmin'
  const user = {
    id: 'u1',
    email: 'u1@example.test',
    name: 'Asha Rai',
    tenantId: 't1',
    globalRole: tenantAdmin ? 'TenantAdmin' : 'StandardUser',
    assignments: tenantAdmin ? {} : { [SCHOOL]: role as SchoolRole },
  } as unknown as UserIdentity
  useAuthStore.setState({ user })
  useAppStore.setState({ activeSchoolId: schoolId })
}

function home() {
  const { container } = render(<HomePage />)
  const el = container.querySelector('[data-home]')
  return { kind: el?.getAttribute('data-home') ?? null, persona: el?.textContent ?? '' }
}

/** Staff get the one Today, which picks its sections from their jobs (TodayPage's own tests). */
const EXPECTED: Record<string, { kind: 'today' | 'student-portal' | 'portal' }> = {
  TenantAdmin: { kind: 'today' },
  Principal: { kind: 'today' },
  VicePrincipal: { kind: 'today' },
  Staff: { kind: 'today' },
  Accountant: { kind: 'today' },
  Teacher: { kind: 'today' },
  Counselor: { kind: 'today' },
  Nurse: { kind: 'today' },
  Student: { kind: 'student-portal' },
  Parent: { kind: 'portal' },
}

describe('HomePage: a Home for every role', () => {
  const saved = { auth: useAuthStore.getState(), app: useAppStore.getState() }
  beforeEach(() => {
    layout.value = 'desktop'
  })
  afterEach(() => {
    useAuthStore.setState(saved.auth, true)
    useAppStore.setState(saved.app, true)
  })

  it('covers every e2e role', () => {
    expect([...E2E_ROLES].sort()).toEqual(Object.keys(EXPECTED).sort())
  })

  it.each(E2E_ROLES as string[])('%s', (role) => {
    const want = EXPECTED[role]
    for (const width of ['phone', 'tablet', 'desktop'] as const) {
      layout.value = width
      signIn(role)
      const got = home()
      expect(got.kind).toBe(want.kind)
      document.body.innerHTML = ''
    }
  })

  it('an admin with no school yet gets Today, not an old dashboard', () => {
    signIn('TenantAdmin', null)
    expect(home()).toEqual({ kind: 'no-school-today', persona: 'admin' })
    expect(screen.queryByText('admin')).not.toBeNull()
  })
})
