/**
 * Every seedable role has a Home (S9-07): staff get Today at every width,
 * staff with no school Today's no-school frame, students their dashboard,
 * parents the widget layout. The roles are e2e's E2E_ROLES.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { E2E_ROLES } from '../../../../../e2e/fixtures/role-data.mjs'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import HomePage from '../HomePage'

const layout = vi.hoisted(() => ({ value: 'desktop' as 'phone-portrait' | 'tablet' | 'desktop' }))

vi.mock('../../hooks/useShellLayout', () => ({ useShellLayout: () => layout.value }))
vi.mock('../../lib/shell-context', () => ({ useOptionalShell: () => null }))
vi.mock('../../components/home/phone/PhoneToday', () => ({
  PhoneToday: ({ persona }: { persona: string }) => <div data-home="phone-today">{persona}</div>,
}))
vi.mock('../../components/today/WideToday', () => ({
  WideToday: ({ persona }: { persona: string }) => <div data-home="wide-today">{persona}</div>,
  NoSchoolToday: ({ persona }: { persona: string }) => <div data-home="no-school-today">{persona}</div>,
}))
vi.mock('../../components/home/StudentDashboard', () => ({
  StudentDashboard: () => <div data-home="student" />,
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

const EXPECTED: Record<string, { kind: 'today' | 'student' | 'portal'; persona?: string }> = {
  TenantAdmin: { kind: 'today', persona: 'admin' },
  Principal: { kind: 'today', persona: 'principal' },
  VicePrincipal: { kind: 'today', persona: 'principal' },
  Staff: { kind: 'today', persona: 'principal' },
  Accountant: { kind: 'today', persona: 'accountant' },
  Teacher: { kind: 'today', persona: 'teacher' },
  Counselor: { kind: 'today', persona: 'teacher' },
  Nurse: { kind: 'today', persona: 'teacher' },
  Student: { kind: 'student' },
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
    for (const width of ['phone-portrait', 'tablet', 'desktop'] as const) {
      layout.value = width
      signIn(role)
      const got = home()
      if (want.kind === 'today') {
        expect(got.kind).toBe(width === 'phone-portrait' ? 'phone-today' : 'wide-today')
        expect(got.persona).toBe(want.persona)
      } else {
        expect(got.kind).toBe(want.kind)
      }
      document.body.innerHTML = ''
    }
  })

  it('an admin with no school yet gets Today, not an old dashboard', () => {
    signIn('TenantAdmin', null)
    expect(home()).toEqual({ kind: 'no-school-today', persona: 'admin' })
    expect(screen.queryByText('admin')).not.toBeNull()
  })
})
