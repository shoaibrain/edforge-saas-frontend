/**
 * The `/calendar` gate and its entry points behind `calendarHomes` (#717
 * CA-01, FL-01): flag off, nothing new shows; parents and students go to
 * their portal's calendar.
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
const state = vi.hoisted(() => ({ flag: false, user: null as unknown, schoolId: 'school-sm' as string | null }))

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
    useCalendarFlag: () => state.flag,
    usePermissionCheck: () => (ctx: Parameters<typeof real.can>[1]) => real.can(state.user as UserIdentity, ctx),
  }
})
vi.mock('../index', () => ({ default: () => <p>calendar page</p> }))

import { CalendarRoute } from '../CalendarRoute'
import { useSecureNavGroups } from '../../../hooks/useSecureNavItems'

function person(role: SchoolRole): UserIdentity {
  return { id: `u-${role}`, name: 'Test', email: 't@example.edu', tenantId: 't', globalRole: 'StandardUser', assignments: { [SCHOOL]: role } } as UserIdentity
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  state.flag = false
  state.user = person('Principal')
  state.schoolId = SCHOOL
})

describe('/calendar', () => {
  it('does not exist while the flag is off', () => {
    render(<CalendarRoute />)
    expect(screen.queryByText('calendar page')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('opens for staff while the flag is on', async () => {
    state.flag = true
    render(<CalendarRoute />)
    expect(await screen.findByText('calendar page')).toBeInTheDocument()
  })

  it.each([
    ['Parent', '/parent-portal/attendance'],
    ['Student', '/student-portal/attendance'],
  ] as const)('sends a %s to the portal calendar', (role, to) => {
    state.flag = true
    state.user = person(role)
    render(<CalendarRoute />)
    expect(screen.getByTestId('redirect')).toHaveTextContent(to)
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

  it('adds Calendar to the desktop modules and the Academics sections only with the flag on', () => {
    const home = renderHook(() => useSecureNavGroups(getModuleConfig('home').groups), { wrapper })
    const academics = renderHook(() => useSecureNavGroups(getModuleConfig('academics').groups), { wrapper })
    expect(ids(home.result.current)).not.toContain('calendar')
    expect(ids(academics.result.current)).not.toContain('academics-calendar')
    state.flag = true
    home.rerender()
    academics.rerender()
    expect(ids(home.result.current)).toContain('calendar')
    expect(ids(academics.result.current)).toContain('academics-calendar')
  })
})
