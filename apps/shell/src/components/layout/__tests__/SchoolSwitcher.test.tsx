/**
 * The school switcher (SS1): who sees which schools, Manage schools beside New
 * school, translated copy, and one schools call (no per-row year state).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { School, UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, activeSchoolId: null as string | null }))
const setActiveSchool = vi.hoisted(() => vi.fn())
const getSchools = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, search: _search, ...rest }: { to: string; children: ReactNode; search?: unknown }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: state.activeSchoolId, isSchoolTransitioning: false }),
}))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ setActiveSchool }) }))
vi.mock('../../../services/tenant.service', () => ({ tenantService: { getSchools } }))

import { SchoolSwitcher } from '../SchoolSwitcher'
import { workSchoolIds } from '../../../lib/shell-people'

const ALL: School[] = [
  schoolRow('goldenGate'),
  schoolRow('himalayan'),
  schoolRow('scoggins'),
  schoolRow('westfield', { status: 'setup', isActive: false }),
]

async function open(user: UserIdentity, activeSchoolId: string) {
  state.user = user
  state.activeSchoolId = activeSchoolId
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolSwitcher />
    </QueryClientProvider>,
  )
  const trigger = await screen.findByRole('button', { name: new RegExp(SCHOOLS.scoggins.name) })
  fireEvent.click(trigger)
  return screen.getByRole('menu')
}

const rowNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('menuitem')
    .map((row) => row.querySelector('b')?.textContent)
    .filter(Boolean)

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(async () => {
  vi.clearAllMocks()
  getSchools.mockResolvedValue(ALL)
  await i18n.changeLanguage('en')
})

describe('SchoolSwitcher', () => {
  it('an organization admin sees every school, can find one, and can add or manage schools', async () => {
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(rowNames(menu)).toEqual(['Golden Gate School', 'Himalayan Model School', 'Scoggins Middle School', 'Westfield High School'])
    expect(within(menu).getByText('All schools')).toBeInTheDocument()
    expect(within(menu).getByPlaceholderText('Find a school')).toBeInTheDocument()
    expect(within(menu).getByText('Setting up')).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'New school' })).toHaveAttribute('href', '/settings/organization/schools/new')
    expect(within(menu).getByRole('menuitem', { name: 'Manage schools' })).toHaveAttribute('href', '/settings/organization')
  })

  it('marks the current school and switches on a pick', async () => {
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(within(menu).getByRole('menuitem', { name: /Scoggins/ })).toHaveAttribute('aria-current', 'true')
    expect(within(menu).getByRole('menuitem', { name: /Golden Gate/ })).not.toHaveAttribute('aria-current')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Golden Gate/ }))
    expect(setActiveSchool).toHaveBeenCalledWith(SCHOOLS.goldenGate.id)
  })

  it('a principal of two schools sees those two, with no admin links', async () => {
    const menu = await open(PERSONAS.principalOfTwo, SCHOOLS.scoggins.id)
    expect(rowNames(menu)).toEqual(['Himalayan Model School', 'Scoggins Middle School'])
    expect(within(menu).getByText('Your schools')).toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: 'Manage schools' })).not.toBeInTheDocument()
    expect(within(menu).queryByPlaceholderText('Find a school')).not.toBeInTheDocument()
  })

  it('a teacher who is also a parent sees only the school they work at', async () => {
    const menu = await open(PERSONAS.teacherAndParent, SCHOOLS.scoggins.id)
    expect(rowNames(menu)).toEqual(['Scoggins Middle School'])
    expect(within(menu).getByText('Teacher')).toBeInTheDocument()
    expect(workSchoolIds(PERSONAS.teacherAndParent)).toEqual([SCHOOLS.scoggins.id])
  })

  it('phones: the school name opens a bottom sheet; a pick switches and closes it', async () => {
    state.user = PERSONAS.orgAdmin
    state.activeSchoolId = SCHOOLS.scoggins.id
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <SchoolSwitcher variant="sheet" />
      </QueryClientProvider>,
    )
    const trigger = await screen.findByRole('button', { name: new RegExp(SCHOOLS.scoggins.name) })
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    fireEvent.click(trigger)
    const sheet = await screen.findByRole('dialog', { name: 'All schools' })
    expect(sheet.querySelector('[data-sheet]')).not.toBeNull()
    expect(within(sheet).getByRole('link', { name: 'Manage schools' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: /Himalayan Model School/ }))
    expect(setActiveSchool).toHaveBeenCalledWith(SCHOOLS.himalayan.id)
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('makes one schools call, with no per-school year reads', async () => {
    await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(getSchools).toHaveBeenCalledTimes(1)
  })

  it('speaks Nepali', async () => {
    await i18n.changeLanguage('ne')
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(within(menu).getByText('सबै विद्यालय')).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'विद्यालयहरू व्यवस्थापन' })).toBeInTheDocument()
  })
})
