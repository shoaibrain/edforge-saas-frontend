/**
 * The `/calendar` gate and its entry points (#717 CA-01): staff get the page,
 * parents and students go to their portal's calendar. No rollout flag decides
 * either any more (S2-11).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, renderHook, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type * as Abac from '@edforge/abac'
import { detectModuleFromPath, getModuleConfig } from '../../../config/sidebar-modules'

const SCHOOL = 'school-sm'
const state = vi.hoisted(() => ({ user: null as unknown, schoolId: 'school-sm' as string | null }))

vi.mock('@tanstack/react-router', () => ({
  Navigate: ({ to }: { to: string }) => <p data-testid="redirect">{to}</p>,
}))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (select: (s: { user: unknown }) => unknown) => select({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: { activeSchoolId: string | null }) => unknown) => select({ activeSchoolId: state.schoolId }),
}))
vi.mock('@edforge/abac', async (importOriginal) => {
  const real = await importOriginal<typeof Abac>()
  return {
    ...real,
    usePermissionCheck: () => (ctx: Parameters<typeof real.can>[1]) => real.can(state.user as UserIdentity, ctx),
  }
})
vi.mock('../CalendarScreen', () => ({ default: () => <p>calendar page</p> }))

import { CalendarRoute } from '../CalendarRoute'
import { useSecureNavGroups } from '../../../hooks/useSecureNavItems'

function person(role: SchoolRole): UserIdentity {
  return { id: `u-${role}`, name: 'Test', email: 't@example.edu', tenantId: 't', globalRole: 'StandardUser', assignments: { [SCHOOL]: role } } as UserIdentity
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  state.user = person('Principal')
  state.schoolId = SCHOOL
})

describe('/calendar', () => {
  it('opens for staff with no rollout flag', async () => {
    render(<CalendarRoute />)
    expect(await screen.findByText('calendar page')).toBeInTheDocument()
  })

  it('sends a Parent to the portal calendar', () => {
    state.user = person('Parent')
    render(<CalendarRoute />)
    expect(screen.getByTestId('redirect')).toHaveTextContent('/parent-portal/attendance')
  })

  it('opens the calendar for a Student', async () => {
    state.user = person('Student')
    render(<CalendarRoute />)
    expect(await screen.findByText('calendar page')).toBeInTheDocument()
  })

  it('is its own module context', () => {
    expect(detectModuleFromPath('/calendar')).toBe('calendar')
    expect(detectModuleFromPath('/calendars')).toBe('home')
    expect(getModuleConfig('calendar').groups).toEqual([])
  })
})

describe('entry points', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
  )
  const ids = (groups: ReturnType<typeof useSecureNavGroups>) => groups.flatMap((g) => g.items.map((i) => i.id))

  it('lists Calendar in the desktop modules with no flag, and Academics links to it (P-4 sidebars board, S2-15)', () => {
    const home = renderHook(() => useSecureNavGroups(getModuleConfig('home').groups), { wrapper })
    const academics = renderHook(() => useSecureNavGroups(getModuleConfig('academics').groups), { wrapper })
    expect(ids(home.result.current)).toContain('calendar')
    expect(ids(academics.result.current)).toContain('academics-calendar')
    expect(getModuleConfig('academics').groups.flatMap((g) => g.items).find((i) => i.id === 'academics-calendar')?.href).toBe('/calendar')
  })
})
