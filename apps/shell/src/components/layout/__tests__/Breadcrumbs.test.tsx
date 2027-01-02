import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

let pathname = '/'
const who = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: who.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))

vi.mock('@tanstack/react-router', () => ({
  // A module is one splat route: the router hands its rest both as `_splat` and as `*`.
  useMatches: () => {
    const splat = pathname.replace(/^\/[^/]+\//, '')
    return [{ pathname, params: { _splat: splat, '*': splat }, routeId: `/${pathname.split('/')[1]}/$` }]
  },
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))

vi.mock('@edforge/i18n', async () => {
  const en = (await import('../../../../../../packages/i18n/src/locales/en/nav.json')).default as Record<string, unknown>
  const resolve = (key: string): unknown =>
    key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), en)
  return {
    useTranslation: () => ({
      t: (key: string, opts?: { defaultValue?: string }) => {
        const v = resolve(key)
        return typeof v === 'string' ? v : (opts?.defaultValue ?? key)
      },
    }),
  }
})

import { Breadcrumbs } from '../Breadcrumbs'

const PAYMENT_ID = '0c9f1f7e-2b7a-4c55-9f64-8a3b1c2d4e5f'
const INVOICE_ID = '7d1e2f3a-4b5c-4d6e-8f70-91a2b3c4d5e6'

describe('Breadcrumbs', () => {
  beforeEach(() => {
    pathname = '/'
    who.user = null
  })

  it('draws no trail on a receipt, as its approved frame does', () => {
    pathname = `/finance/payments/${PAYMENT_ID}/receipt`
    const { container } = render(<Breadcrumbs />)

    expect(container).toBeEmptyDOMElement()
  })

  it.each(['Parent', 'Student'])('draws no staff trail on the class page for a %s', (role) => {
    who.user = { globalRole: 'User', assignments: { 'school-1': role } }
    pathname = `/academics/classrooms/${INVOICE_ID}`
    const { container } = render(<Breadcrumbs />)

    expect(container).toBeEmptyDOMElement()
  })

  it('keeps id crumbs whose path is a real page', () => {
    pathname = `/finance/invoices/${INVOICE_ID}/edit`
    render(<Breadcrumbs />)

    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toContain(`/finance/invoices/${INVOICE_ID}`)
  })

  it('names a module page by its segment, not the splat param (/academics/curriculum)', () => {
    pathname = '/academics/curriculum'
    render(<Breadcrumbs />)

    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/academics'])
    expect(screen.getByText('Curriculum')).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByText('*')).toBeNull()
  })

  it('draws no trail on a module place (/academics/students), as the approved frames do', () => {
    pathname = '/academics/students'
    render(<Breadcrumbs />)

    expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
  })

  it('names the Academics › Setup pages moved from Settings, with Setup as a plain crumb', () => {
    pathname = '/academics/setup/classes'
    render(<Breadcrumbs />)

    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/academics'])
    expect(screen.getByText('Setup')).toBeInTheDocument()
    expect(screen.getByText('Grades and classes')).toHaveAttribute('aria-current', 'page')
  })

  it('names Settings › Users & access (S2-14)', () => {
    pathname = '/settings/organization/access'
    render(<Breadcrumbs />)

    expect(screen.getByText('Users & access')).toHaveAttribute('aria-current', 'page')
  })

  describe('staff trails follow the persona (P-4, S7-07), never from Today', () => {
    const at = (role: string) => ({ globalRole: 'StandardUser', assignments: { 'school-1': role } })
    const crumbs = () => screen.getByRole('navigation', { name: 'Breadcrumb navigation' }).querySelectorAll('li')
    const words = () => Array.from(crumbs()).map((li) => li.textContent?.replace('›', ''))
    // The classroom page names its segment, as academics' classroom-title does.
    const nameClassroom = () => act(() => void window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: INVOICE_ID, label: 'Grade 7 A' } })))

    it('an admin reads Classes › the classroom: no module crumb, no Today crumb (design 2.0.2)', () => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = `/academics/classrooms/${INVOICE_ID}`
      render(<Breadcrumbs />)
      nameClassroom()
      expect(words()).toEqual(['Classes', 'Grade 7 A'])
      expect(screen.queryByRole('link', { name: 'Today' })).toBeNull()
    })

    it.each(['year', 'day', 'classes', 'rooms'])('draws no trail on the %s setup page, which sits under Settings', (page) => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = `/academics/setup/${page}`
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
    })

    it('names the page open under a record that has no address of its own', () => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = `/academics/classrooms/${INVOICE_ID}`
      render(<Breadcrumbs />)
      act(() => void window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: INVOICE_ID, label: 'Grade 7 A', page: 'Details' } })))
      expect(words()).toEqual(['Classes', 'Grade 7 A', 'Details'])
      expect(screen.getByRole('link', { name: 'Grade 7 A' })).toBeTruthy()
      nameClassroom()
      expect(words()).toEqual(['Classes', 'Grade 7 A'])
    })

    it("weights the last crumb on every page but a record's", () => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = `/academics/classrooms/${INVOICE_ID}`
      render(<Breadcrumbs />)
      nameClassroom()
      expect(screen.getByText('Grade 7 A')).toHaveClass('font-semibold')
      act(() => void window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: INVOICE_ID, label: 'Grade 7 A', page: 'Details', record: true } })))
      expect(screen.getByText('Details')).not.toHaveClass('font-semibold')
    })

    it('a teacher reads the same trail; the class list takes the place word', () => {
      who.user = at('Teacher')
      pathname = `/academics/classrooms/${INVOICE_ID}`
      render(<Breadcrumbs />)
      nameClassroom()
      expect(words()).toEqual(['Classes', 'Grade 7 A'])
      expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/academics/classrooms'])
    })

    it('a top-level page has no trail (an accountant on Accounts)', () => {
      who.user = at('Accountant')
      pathname = '/finance/accounts'
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
    })

    it('This school pages read Settings › School profile (S7-11)', () => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = '/settings/school'
      render(<Breadcrumbs />)
      expect(words()).toEqual(['Settings', 'School profile'])
    })

    it('an invoice has no trail, as drawn', () => {
      who.user = at('Principal')
      pathname = `/finance/invoices/${INVOICE_ID}`
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
    })

    it('the calendar has no trail', () => {
      who.user = at('Teacher')
      pathname = '/calendar'
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
    })

    it('an admin reads Academics first on Timetable, as its frame draws it', () => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = '/academics/timetable'
      render(<Breadcrumbs />)
      expect(words()).toEqual(['Academics', 'Timetable'])
      expect(screen.getByRole('link', { name: 'Academics' })).toHaveAttribute('href', '/academics')
    })

    it('a teacher, who has no module level, reads no trail on Timetable', () => {
      who.user = at('Teacher')
      pathname = '/academics/timetable'
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
    })

    it('a deeper Finance page draws no module crumb', () => {
      who.user = at('Principal')
      pathname = `/finance/accounts/${INVOICE_ID}`
      render(<Breadcrumbs />)
      expect(words()).not.toContain('Finance')
    })

    it.each([
      ['an admin on Buses', { globalRole: 'TenantAdmin', assignments: {} }, '/people/transport/buses'],
      ['an admin on the day\u2019s trips', { globalRole: 'TenantAdmin', assignments: {} }, '/people/transport'],
      ['a driver on Drive', { globalRole: 'StandardUser', assignments: { 'school-1': 'Staff' } }, '/people/transport/drive'],
      ['a helper on Trip', { globalRole: 'StandardUser', assignments: { 'school-1': 'Staff' } }, '/people/transport/trip'],
    ])('a place page has no trail: %s', (_, user, path) => {
      who.user = user
      pathname = path
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
    })

    it("a parent's top-level portal page has no trail", () => {
      who.user = at('Parent')
      pathname = '/parent-portal/fees'
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
    })

    it("a parent reads Today › the child on the child's page, once the page has said so", () => {
      who.user = at('Parent')
      pathname = `/academics/students/${INVOICE_ID}`
      render(<Breadcrumbs />)
      expect(screen.queryByRole('navigation', { name: 'Breadcrumb navigation' })).toBeNull()
      act(() => {
        window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: pathname, items: [{ label: 'Today', path: '/home' }, { label: 'Asha Rai' }] } }))
      })
      expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/home')
      expect(screen.getByRole('navigation', { name: 'Breadcrumb navigation' })).toHaveTextContent('Today›Asha Rai')
    })

    it("on a view of the child's page the child's step goes back to that page", () => {
      who.user = at('Parent')
      pathname = `/academics/students/${INVOICE_ID}`
      render(<Breadcrumbs />)
      act(() => {
        window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: pathname, items: [{ label: 'Today', path: '/home' }, { label: 'Asha Rai', path: pathname }, { label: 'Health' }] } }))
      })
      expect(screen.getByRole('link', { name: 'Asha Rai' })).toHaveAttribute('href', pathname)
      expect(screen.getByRole('navigation', { name: 'Breadcrumb navigation' })).toHaveTextContent('Today›Asha Rai›Health')
    })
  })
})
