/**
 * Finance's places per persona and device (F-2): the place each Finance route
 * lights on the phone's dock and on the tablet's rail and the desktop's
 * sidebar (one model), after the sidebar's permission filter. Payment plans
 * and credit notes are an account's records; repeats are an invoice's; Fee
 * setup shows only to those who set fees.
 */
import { describe, expect, it } from 'vitest'
import { ROLE_PERMISSIONS } from '@edforge/abac'
import type { NavItem, NavItemGroup } from '../../config/sidebar-modules'
import { shellNavActiveId, shellNavModel } from '../../hooks/useShellNav'
import { deriveDock } from '../phone-dock'
import { PORTAL_PLACES, placeOwning } from '../persona-places'
import { phonePersona } from '../phone-persona'

type Role = 'Principal' | 'VicePrincipal' | 'Accountant' | 'Parent'
const SCHOOL = 'school-1'
const ADMIN = { globalRole: 'TenantAdmin', assignments: {} } as const
const at = (role: Role) => ({ globalRole: 'StandardUser', assignments: { [SCHOOL]: role } }) as never
type User = typeof ADMIN | ReturnType<typeof at>

/** The sidebar's permission filter (useSecureNavGroups), read from the role defaults. */
function visible(user: User, groups: NavItemGroup[]): NavItemGroup[] {
  const role = (user as { assignments: Record<string, Role> }).assignments[SCHOOL]
  const allowed = (item: NavItem) => {
    if (user.globalRole === 'TenantAdmin' || !item.permission) return true
    const actions = (ROLE_PERMISSIONS[role] as Record<string, readonly string[]> | undefined)?.[item.permission.resource] ?? []
    return actions.includes(item.permission.action)
  }
  return groups.map((g) => ({ ...g, items: g.items.filter(allowed) })).filter((g) => g.items.length > 0)
}

/** Desktop and tablet: the sidebar's pages and the item it lights. */
function wide(path: string, user: User) {
  const model = shellNavModel(path, user as never, SCHOOL)
  const groups = visible(user, model.groups)
  return { kind: model.kind, items: groups.flatMap((g) => g.items.map((i) => i.id)), lit: shellNavActiveId({ kind: model.kind, groups }, path) }
}

/** Phone: the dock's lit place, or the page a pushed screen goes back to. */
function phone(path: string, user: User): string | null {
  const dock = deriveDock(path, {}, phonePersona(user as never, SCHOOL))
  if (dock.level === 'pushed') return `pushed:${dock.parent}`
  return dock.level === 'root' || dock.level === 'module' ? dock.activeId : dock.level
}

const PAGES = ['finance-home', 'payments', 'invoices', 'student-accounts', 'agreements', 'reports']

describe.each([
  ['admin', ADMIN as User, true],
  ['principal', at('Principal'), true],
  ['vice principal', at('VicePrincipal'), false],
])('%s: Finance opens in place with its four places', (_who, user, setsFees) => {
  it('lists Overview, Payments, Invoices, Accounts, then Payment plans, Reports, and Fee setup only for those who set fees', () => {
    const { kind, items } = wide('/finance', user)
    expect(kind).toBe('module')
    expect(items).toEqual(setsFees ? [...PAGES, 'fee-structures'] : PAGES)
    expect(items).not.toContain('credit-notes')
    expect(items).not.toContain('repeats')
  })

  it.each([
    ['/finance', 'finance-home', 'finance:overview'],
    ['/finance/payments/pay-1/receipt', 'payments', 'finance:payments'],
    ['/finance/invoices/inv-1', 'invoices', 'finance:invoices'],
    ['/finance/invoices/repeats', 'invoices', 'finance:invoices'],
    ['/finance/accounts/stu-1', 'student-accounts', 'finance:accounts'],
    ['/finance/credit-notes', 'student-accounts', 'finance:accounts'],
    ['/finance/agreements', 'agreements', 'finance:accounts'],
    ['/finance/agreements/agr-1', 'agreements', 'finance:accounts'],
  ])('%s lights %s on the sidebar and %s on the dock', (path, sidebarId, dockId) => {
    expect(wide(path, user).lit).toBe(sidebarId)
    expect(phone(path, user)).toBe(dockId)
  })

  it('Reports lights on the sidebar and is pushed from Finance on the phone', () => {
    expect(wide('/finance/reports', user).lit).toBe('reports')
    expect(phone('/finance/reports', user)).toBe('pushed:/finance')
  })

  it('Fee setup lights for every setup page on the sidebar and is pushed from Finance on the phone', () => {
    if (setsFees) expect(wide('/finance/configuration/discount-rules', user).lit).toBe('fee-structures')
    expect(phone('/finance/configuration/fee-structures', user)).toBe('pushed:/finance')
  })
})

describe('accountant: Finance is their places', () => {
  const user = at('Accountant')

  it('lists Today, Payments, Invoices, Accounts, Payment plans, Reports and Fee setup, then Calendar and Settings', () => {
    const { kind, items } = wide('/finance/payments', user)
    expect(kind).toBe('places')
    expect(items).toEqual(['home', 'payments', 'invoices', 'accounts', 'finance:payment-plans', 'finance:reports', 'finance:fee-setup', 'calendar', 'settings'])
  })

  it.each([
    ['/home', 'home', 'home'],
    ['/finance/payments/pay-1/receipt', 'payments', 'payments'],
    ['/finance/invoices/repeats', 'invoices', 'invoices'],
    ['/finance/accounts/stu-1', 'accounts', 'accounts'],
    ['/finance/credit-notes/cn-1', 'accounts', 'accounts'],
    ['/finance/agreements', 'finance:payment-plans', 'accounts'],
    ['/finance/agreements/agr-1/change', 'finance:payment-plans', 'accounts'],
    ['/finance/configuration/payment-gateways', 'finance:fee-setup', 'pushed:/finance'],
    ['/finance/reports', 'finance:reports', 'pushed:/finance'],
  ])('%s lights %s on the sidebar and %s on the dock', (path, sidebarId, dockId) => {
    expect(wide(path, user).lit).toBe(sidebarId)
    expect(phone(path, user)).toBe(dockId)
  })
})

describe('parent: Fees is their Finance', () => {
  const user = at('Parent')

  it('lights Fees on the dock and sees none of the school’s Finance places', () => {
    expect(placeOwning('/parent-portal/fees', PORTAL_PLACES.parent)?.id).toBe('fees')
    expect(phone('/parent-portal/fees', user)).toBe('portal')
    expect(wide('/finance/invoices', user).items).toEqual([])
  })
})
