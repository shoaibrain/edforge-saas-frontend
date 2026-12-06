import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

let pathname = '/'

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
    pathname = '/academics/setup/grades'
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
})
