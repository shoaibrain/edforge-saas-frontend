/**
 * The school switcher (SS1): who sees which schools, what each row says,
 * translated copy, and one schools call (no per-row year state).
 * S12-02: an organization admin with two or more schools gets All schools,
 * which opens the Schools hub (P-6 board 2).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { i18n, initI18n } from '@edforge/i18n'
import type { School, UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS, schoolRow } from '@/test/personas'

const state = vi.hoisted(() => ({ user: null as UserIdentity | null, activeSchoolId: null as string | null, pathname: '/home' }))
const setActiveSchool = vi.hoisted(() => vi.fn())
const getSchools = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: state.pathname } }),
  Link: ({ to, children, search: _search, replace: _replace, onClick, ...rest }: { to: string; children: ReactNode; search?: unknown; replace?: boolean; onClick?: () => void }) => (
    <a
      href={to}
      {...rest}
      onClick={(e) => {
        e.preventDefault()
        onClick?.()
      }}
    >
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

import { SchoolSwitcher, SidebarSchoolHead } from '../SchoolSwitcher'
import { workSchoolIds } from '../../../lib/shell-people'

const ALL: School[] = [
  schoolRow('goldenGate'),
  schoolRow('himalayan'),
  schoolRow('scoggins'),
  schoolRow('westfield', { status: 'setup', isActive: false }),
]

async function open(user: UserIdentity, activeSchoolId: string, trigger: RegExp = new RegExp(SCHOOLS.scoggins.name)) {
  state.user = user
  state.activeSchoolId = activeSchoolId
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <SchoolSwitcher />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: trigger }))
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
  state.pathname = '/home'
  getSchools.mockResolvedValue(ALL)
  await i18n.changeLanguage('en')
})

describe('SchoolSwitcher', () => {
  it('an organization admin sees every school and can find one; adding schools is not in the menu', async () => {
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(rowNames(menu)).toEqual(['All schools', 'Golden Gate School', 'Himalayan Model School', 'Scoggins Middle School', 'Westfield High School'])
    expect(within(menu).getByPlaceholderText('Find a school')).toBeInTheDocument()
    expect(within(menu).getByText(/· Setting up$/)).toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: /New school|Manage schools/ })).not.toBeInTheDocument()
  })

  it('marks the current school and switches on a pick', async () => {
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(within(menu).getByRole('menuitem', { name: /Scoggins/ })).toHaveAttribute('aria-current', 'true')
    expect(within(menu).getByRole('menuitem', { name: /Golden Gate/ })).not.toHaveAttribute('aria-current')
    fireEvent.click(within(menu).getByRole('menuitem', { name: /Golden Gate/ }))
    expect(setActiveSchool).toHaveBeenCalledWith(SCHOOLS.goldenGate.id)
  })

  it('a principal of two schools sees those two, with no admin links and no header (the drawn short menu)', async () => {
    const menu = await open(PERSONAS.principalOfTwo, SCHOOLS.scoggins.id)
    expect(rowNames(menu)).toEqual(['Himalayan Model School', 'Scoggins Middle School'])
    expect(within(menu).queryByText('Your schools')).not.toBeInTheDocument()
    expect(within(menu).queryByPlaceholderText('Find a school')).not.toBeInTheDocument()
  })

  it('a teacher who is also a parent sees only the school they work at', async () => {
    const menu = await open(PERSONAS.teacherAndParent, SCHOOLS.scoggins.id)
    expect(rowNames(menu)).toEqual(['Scoggins Middle School'])
    expect(within(menu).getByText('Teacher')).toBeInTheDocument()
    expect(workSchoolIds(PERSONAS.teacherAndParent)).toEqual([SCHOOLS.scoggins.id])
  })

  it('says each school’s town before the role there', async () => {
    getSchools.mockResolvedValue([schoolRow('scoggins', { address: { city: 'Ridgeton' } as School['address'] }), schoolRow('himalayan')])
    const menu = await open(PERSONAS.principalOfTwo, SCHOOLS.scoggins.id)
    expect(within(menu).getByRole('menuitem', { name: /Scoggins/ })).toHaveTextContent('Ridgeton · Principal')
    expect(within(menu).getByRole('menuitem', { name: /Himalayan/ })).not.toHaveTextContent('·')
  })

  it('a find field appears only past three schools (SC-2)', async () => {
    getSchools.mockResolvedValue(ALL.slice(0, 3))
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(within(menu).queryByPlaceholderText('Find a school')).not.toBeInTheDocument()
  })

  it('past ten schools the menu keeps a header over the rows', async () => {
    getSchools.mockResolvedValue([...ALL, ...Array.from({ length: 8 }, (_, i) => schoolRow('goldenGate', { id: `extra-${i}`, name: `Extra ${i}` }))])
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(within(menu).getByText('Schools')).toBeInTheDocument()
  })

  it('makes one schools call, with no per-school year reads', async () => {
    await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(getSchools).toHaveBeenCalledTimes(1)
  })

  describe('All schools (S12-02)', () => {
    it('comes first for an organization admin, says how many schools, and opens the hub', async () => {
      const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
      const all = within(menu).getAllByRole('menuitem')[0]
      expect(all).toHaveAttribute('href', '/schools')
      expect(all).toHaveTextContent('All schools')
      expect(all).toHaveTextContent('4 schools, side by side')
      expect(all).not.toHaveAttribute('aria-current')
      expect(within(menu).queryByText('Schools')).not.toBeInTheDocument()
    })

    it('on the hub the trigger reads All schools, All schools is current, and a school opens its Academics', async () => {
      state.pathname = '/schools'
      const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id, /All schools/)
      expect(screen.getByRole('button', { name: 'All schools 4 schools Switch school' })).toHaveTextContent('4 schools')
      expect(within(menu).getAllByRole('menuitem')[0]).toHaveAttribute('aria-current', 'page')
      expect(within(menu).getByRole('menuitem', { name: /Scoggins/ })).not.toHaveAttribute('aria-current')
      const goldenGate = within(menu).getByRole('menuitem', { name: /Golden Gate/ })
      expect(goldenGate).toHaveAttribute('href', '/academics')
      fireEvent.click(goldenGate)
      expect(setActiveSchool).toHaveBeenCalledWith(SCHOOLS.goldenGate.id)
    })

    it('opening the active school from the hub does not switch', async () => {
      state.pathname = '/schools'
      const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id, /All schools/)
      fireEvent.click(within(menu).getByRole('menuitem', { name: /Scoggins/ }))
      expect(setActiveSchool).not.toHaveBeenCalled()
    })

    it('is not offered to staff, nor to an admin with one school', async () => {
      state.pathname = '/schools'
      let menu = await open(PERSONAS.principalOfTwo, SCHOOLS.scoggins.id)
      expect(within(menu).queryByRole('menuitem', { name: /All schools/ })).not.toBeInTheDocument()
      expect(within(menu).getByRole('menuitem', { name: /Scoggins/ })).toHaveAttribute('aria-current', 'true')
      cleanup()
      getSchools.mockResolvedValue([schoolRow('scoggins')])
      menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
      expect(within(menu).queryByRole('menuitem', { name: /All schools/ })).not.toBeInTheDocument()
    })

    it('a search hides it while it filters the schools', async () => {
      const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
      fireEvent.change(within(menu).getByPlaceholderText('Find a school'), { target: { value: 'gold' } })
      expect(within(menu).queryByRole('menuitem', { name: /All schools/ })).not.toBeInTheDocument()
      expect(rowNames(menu)).toEqual(['Golden Gate School'])
    })
  })

  it('the sidebar head claims nothing about a school while the list has not arrived', async () => {
    getSchools.mockRejectedValue(new Error('offline'))
    state.user = PERSONAS.orgAdmin
    state.activeSchoolId = SCHOOLS.goldenGate.id
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SidebarSchoolHead />
      </QueryClientProvider>,
    )
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    expect(getSchools).toHaveBeenCalled()
  })

  it('the sidebar head names a parent’s one school with their role, and opens nothing', async () => {
    state.user = PERSONAS.parent
    state.activeSchoolId = SCHOOLS.goldenGate.id
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SidebarSchoolHead />
      </QueryClientProvider>,
    )
    expect(await screen.findByText(SCHOOLS.goldenGate.name)).toBeInTheDocument()
    expect(screen.getByText('Parent')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('speaks Nepali', async () => {
    await i18n.changeLanguage('ne')
    const menu = await open(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)
    expect(within(menu).getByText('सबै विद्यालय')).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: /सबै विद्यालय/ })).toHaveTextContent('सँगसँगै')
  })
})

describe('when the schools do not load', () => {
  it('the header says so with Try again, never "No school assigned" or New school', async () => {
    getSchools.mockRejectedValue(new Error('down'))
    state.user = PERSONAS.orgAdmin
    state.activeSchoolId = null
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SchoolSwitcher />
      </QueryClientProvider>,
    )
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Schools didn't load")
    expect(screen.queryByText('No school assigned')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    getSchools.mockClear()
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }))
    await vi.waitFor(() => expect(getSchools).toHaveBeenCalled())
  })
})
