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

  it('leaves the payment id out of the receipt trail (no /finance/payments/:id page)', () => {
    pathname = `/finance/payments/${PAYMENT_ID}/receipt`
    render(<Breadcrumbs />)

    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/home', '/finance', '/finance/payments'])
    expect(screen.queryByText('Details')).toBeNull()
    expect(screen.getByText('Receipt')).toHaveAttribute('aria-current', 'page')
  })

  it('keeps id crumbs whose path is a real page', () => {
    pathname = `/finance/invoices/${INVOICE_ID}/edit`
    render(<Breadcrumbs />)

    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toContain(`/finance/invoices/${INVOICE_ID}`)
  })

  it("a payment plan reads the student's name, Payment plan, New", () => {
    pathname = '/finance/accounts/stu-200/plan/new'
    render(<Breadcrumbs />)
    act(() => void window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: 'stu-200', label: 'Asha Karki' } })))

    expect(screen.getByText('Asha Karki')).toBeInTheDocument()
    expect(screen.getByText('Payment plan')).toBeInTheDocument()
    expect(screen.queryByText('Plan')).toBeNull()
    expect(screen.queryByText('Stu 200')).toBeNull()
  })

  it('names a module page by its segment, not the splat param (/academics/curriculum)', () => {
    pathname = '/academics/curriculum'
    render(<Breadcrumbs />)

    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/home', '/academics'])
    expect(screen.getByText('Curriculum')).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByText('*')).toBeNull()
  })

  it('names the students list the same way (/academics/students)', () => {
    pathname = '/academics/students'
    render(<Breadcrumbs />)

    expect(screen.getByText('Students')).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByText('*')).toBeNull()
  })

  it('names the Academics › Setup pages moved from Settings, with Setup as a plain crumb', () => {
    pathname = '/academics/setup/classes'
    render(<Breadcrumbs />)

    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/home', '/academics'])
    expect(screen.getByText('Setup')).toBeInTheDocument()
    expect(screen.getByText('Grades and classes')).toHaveAttribute('aria-current', 'page')
  })

  it('names Settings › Users & access (S2-14)', () => {
    pathname = '/settings/organization/access'
    render(<Breadcrumbs />)

    expect(screen.getByText('Users & access')).toHaveAttribute('aria-current', 'page')
  })

  describe('staff trails start at Today and follow the persona (P-4, S7-07)', () => {
    const at = (role: string) => ({ globalRole: 'StandardUser', assignments: { 'school-1': role } })
    const crumbs = () => screen.getByRole('navigation', { name: 'Breadcrumb navigation' }).querySelectorAll('li')
    const words = () => Array.from(crumbs()).map((li) => li.textContent)
    // The classroom page names its segment, as academics' classroom-title does.
    const nameClassroom = () => act(() => void window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: INVOICE_ID, label: 'Grade 7 A' } })))

    it('an admin reads Today › Academics › Classrooms › the classroom', () => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = `/academics/classrooms/${INVOICE_ID}`
      render(<Breadcrumbs />)
      nameClassroom()
      expect(words()).toEqual(['Today', 'Academics', 'Classrooms', 'Grade 7 A'])
      expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/home')
    })

    it('a teacher has no module crumb; the classroom list takes the place name', () => {
      who.user = at('Teacher')
      pathname = `/academics/classrooms/${INVOICE_ID}`
      render(<Breadcrumbs />)
      nameClassroom()
      expect(words()).toEqual(['Today', 'Classrooms', 'Grade 7 A'])
      expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/home', '/academics/classrooms'])
    })

    it('an accountant reads Today › Accounts', () => {
      who.user = at('Accountant')
      pathname = '/finance/accounts'
      render(<Breadcrumbs />)
      expect(words()).toEqual(['Today', 'Accounts'])
      expect(screen.getByText('Accounts')).toHaveAttribute('aria-current', 'page')
    })

    it('This school pages read Today › Settings › School profile (S7-11)', () => {
      who.user = { globalRole: 'TenantAdmin', assignments: {} }
      pathname = '/settings/school'
      render(<Breadcrumbs />)
      expect(words()).toEqual(['Today', 'Settings', 'School profile'])
    })

    it('the calendar reads Today › Calendar (S7-11)', () => {
      who.user = at('Teacher')
      pathname = '/calendar'
      render(<Breadcrumbs />)
      expect(words()).toEqual(['Today', 'Calendar'])
    })

    it('a principal keeps the module crumb inside Finance', () => {
      who.user = at('Principal')
      pathname = '/finance/invoices'
      render(<Breadcrumbs />)
      expect(words()).toEqual(['Today', 'Finance', 'Invoices'])
    })

    it('a parent keeps the portal trail from Home', () => {
      who.user = at('Parent')
      pathname = '/parent-portal/fees'
      render(<Breadcrumbs />)
      expect(words()[0]).toBe('Home')
    })
  })
})
