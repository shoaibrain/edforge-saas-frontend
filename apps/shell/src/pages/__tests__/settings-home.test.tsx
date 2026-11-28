/**
 * Settings home (SS2): the organization admin pulse, totals that show "—"
 * when they can't be counted, no district items, link rows filtered by what
 * the person can open, and the two-step strip only when theirs is off.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { School, UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'
import type { AccountCensus } from '@/lib/users-access'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  granted: new Set<string>(),
  census: { kind: 'loading' } as AccountCensus,
  mfaOn: true,
  schools: [] as School[],
  schoolsFailed: false,
}))

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => state.granted.has(`${resource}:${action}`),
}))
vi.mock('@tanstack/react-router', () => ({
  useLocation: () => ({ pathname: '/settings' }),
  Outlet: () => null,
  Link: ({ children, to, search, className }: { children: ReactNode; to: string; search?: Record<string, string>; className?: string }) => (
    <a href={search ? `${to}?${new URLSearchParams(search)}` : to} className={className}>
      {children}
    </a>
  ),
}))
vi.mock('../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: state.user }),
}))
vi.mock('../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOLS.scoggins.id }),
}))
vi.mock('../../lib/shell-context', () => ({
  useShell: () => ({
    tenantName: 'Kathmandu Valley Schools',
    availableSchools: state.schools,
    schoolsLoadFailed: state.schoolsFailed,
    activeSchool: state.schools.find((s) => s.id === SCHOOLS.scoggins.id) ?? null,
    workspaceSettings: { defaultCurrency: 'NPR' },
  }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'AD' }),
}))
vi.mock('../../hooks/useUsers', () => ({ useAccountCensus: () => state.census }))
vi.mock('../../hooks/useMfa', () => ({
  useMfaPreference: () => ({ isSuccess: true, data: { enabled: state.mfaOn ? ['TOTP'] : [] } }),
  isTotpOn: (p: { enabled: string[] }) => p.enabled.includes('TOTP'),
}))

import SettingsPage, { SCHOOL_PAGE_SIZE } from '../SettingsPage'

const COUNTED: AccountCensus = { kind: 'counted', counts: { people: 63, active: 15, invited: 13, expired: 24, disabled: 11 } }

function renderHome(user: UserIdentity, granted: string[] = []) {
  state.user = user
  state.granted = new Set(granted)
  render(<SettingsPage />)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  await i18n.changeLanguage('en')
  state.census = COUNTED
  state.mfaOn = true
  state.schoolsFailed = false
  state.schools = [schoolRow('goldenGate'), schoolRow('scoggins'), schoolRow('westfield', { status: 'setup', isActive: false })]
})

describe('Settings home', () => {
  it('an organization admin gets the pulse: people, schools, what to check', () => {
    state.mfaOn = false
    renderHome(PERSONAS.orgAdmin, ['settings:school:view', 'branding:view'])
    const pulse = screen.getByRole('region', { name: 'Your organization today' })
    expect(within(pulse).getByText('63')).toBeInTheDocument()
    expect(within(pulse).getByText('15 active · 13 invited · 24 expired · 11 disabled')).toBeInTheDocument()
    expect(within(pulse).getByText('2 active · 1 setting up')).toBeInTheDocument()
    expect(within(pulse).getByRole('link', { name: /24\s*invitations expired/ })).toHaveAttribute('href', '/settings/access?account=expired')
    expect(within(pulse).getByRole('link', { name: 'Your two-step sign-in is off' })).toHaveAttribute('href', '/settings/security')
    expect(within(pulse).getByRole('link', { name: 'Invite person' })).toHaveAttribute('href', '/settings/access')
  })

  it('shows no district item and no report-grouping strip', () => {
    renderHome(PERSONAS.orgAdmin)
    expect(screen.queryByText(/district/i)).not.toBeInTheDocument()
  })

  it('shows "—", never a partial number, when the census hits its page cap', () => {
    state.census = { kind: 'capped' }
    renderHome(PERSONAS.orgAdmin)
    const pulse = screen.getByRole('region', { name: 'Your organization today' })
    expect(within(pulse).getByText('—')).toBeInTheDocument()
    expect(within(pulse).getByText('Too many to count here yet')).toBeInTheDocument()
    expect(screen.queryByText(/\d+ people/)).not.toBeInTheDocument()
  })

  it('shows "—" for schools when the list fills a page, since there is no cursor', () => {
    state.schools = Array.from({ length: SCHOOL_PAGE_SIZE }, (_, i) => schoolRow('scoggins', { id: `s-${i}`, name: `School ${i}` }))
    renderHome(PERSONAS.orgAdmin)
    const pulse = screen.getByRole('region', { name: 'Your organization today' })
    expect(within(pulse).getAllByText('—')).toHaveLength(1)
    expect(within(pulse).queryByText(/setting up/)).not.toBeInTheDocument()
    expect(within(pulse).queryByText(/across \d+ schools/)).not.toBeInTheDocument()
  })

  it('shows "—", not "0 schools", when the schools could not be read', () => {
    state.schools = []
    state.schoolsFailed = true
    renderHome(PERSONAS.orgAdmin)
    const pulse = screen.getByRole('region', { name: 'Your organization today' })
    expect(within(pulse).getByLabelText('Not counted')).toBeInTheDocument()
    expect(within(pulse).getByText("Couldn't load the schools right now")).toBeInTheDocument()
    expect(within(pulse).queryByText(/^0$/)).not.toBeInTheDocument()
  })

  it('an organization admin opens every Organization page', () => {
    renderHome(PERSONAS.orgAdmin)
    const org = screen.getByRole('region', { name: 'Organization' })
    expect(within(org).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/settings/workspace',
      '/settings/organization',
      '/settings/access',
      '/settings/roles',
      '/settings/audit',
    ])
    expect(within(org).getByText('63 people')).toBeInTheDocument()
  })

  it('a principal gets no pulse and no Organization card; their school’s activity is under the school', () => {
    renderHome(PERSONAS.principal, ['settings:school:view', 'branding:view'])
    expect(screen.queryByRole('region', { name: 'Your organization today' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Organization' })).not.toBeInTheDocument()
    const school = screen.getByRole('region', { name: 'Scoggins Middle School' })
    expect(within(school).getByRole('link', { name: /Activity/ })).toHaveAttribute('href', '/settings/audit')
    expect(within(school).getByRole('link', { name: /School overview/ })).toHaveAttribute('href', '/settings/school')
  })

  it('shows the two-step strip to someone else only when theirs is off', () => {
    renderHome(PERSONAS.principal, ['settings:school:view'])
    expect(screen.queryByText('Two-step sign-in is off.')).not.toBeInTheDocument()
  })

  it('shows the strip when theirs is off', () => {
    state.mfaOn = false
    renderHome(PERSONAS.teacher)
    expect(screen.getByText('Two-step sign-in is off.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Turn on' })).toHaveAttribute('href', '/settings/security')
  })

  it('a teacher who is also a parent sees You and their roles, nothing they cannot open', () => {
    renderHome(PERSONAS.teacherAndParent)
    expect(screen.getByRole('region', { name: 'You' })).toBeInTheDocument()
    const schools = screen.getByRole('region', { name: 'Your schools' })
    expect(within(schools).getByText('Teacher')).toBeInTheDocument()
    expect(within(schools).getByText('Parent')).toBeInTheDocument()
    expect(document.querySelector('a[href^="/finance"]')).toBeNull()
    expect(document.querySelector('a[href="/settings/workspace"]')).toBeNull()
  })

  it('an accountant sees the finance rows they can open', () => {
    renderHome(PERSONAS.teacher, ['billing:view'])
    expect(screen.getByRole('link', { name: /Fee structures/ })).toHaveAttribute('href', '/finance/configuration/fee-structures')
    expect(screen.queryByRole('link', { name: /Payment gateways/ })).not.toBeInTheDocument()
  })

  it('says admins can also see your settings, not "only you"', () => {
    renderHome(PERSONAS.teacher)
    expect(screen.getByText("You and your organization's admins can see this")).toBeInTheDocument()
    expect(screen.queryByText(/only you/i)).not.toBeInTheDocument()
  })
})
