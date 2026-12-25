/**
 * The persona's places (P-4, S7-01): one config for the dock, the rail and
 * the sidebar. Each persona's Level 1, the rail and sidebar extras, and the
 * Level 2 places' link to their module sidebar item.
 */
import { describe, expect, it } from 'vitest'
import { getModuleConfig } from '../../config/sidebar-modules'
import { LEVEL_1, MODULE_NEEDS, MODULE_PLACES, MODULES, dockNavGroups, moduleNavGroups, hasModuleLevel, moduleLead, moduleOfPath, placeOwning, wideBadges, wideNavGroups } from '../persona-places'
import type { PhonePersona } from '../phone-persona'

const PERSONAS: PhonePersona[] = ['admin', 'principal', 'teacher', 'accountant']
const hrefs = (persona: PhonePersona) => LEVEL_1[persona].map((p) => p.href)
const wide = (persona: PhonePersona) => wideNavGroups(persona).map((g) => [g.id, g.items.map((i) => i.href)])

describe('LEVEL_1: each persona its places, Today first', () => {
  it('admin: Today · Academics · People · Finance', () => {
    expect(hrefs('admin')).toEqual(['/home', '/academics', '/people', '/finance'])
  })

  it('principal: Today · Academics · People, without Finance', () => {
    expect(hrefs('principal')).toEqual(['/home', '/academics', '/people'])
  })

  it('teacher: Today · Classes · Students · Calendar (DK-14 board)', () => {
    expect(hrefs('teacher')).toEqual(['/home', '/academics/classrooms', '/academics/students', '/calendar'])
    expect(LEVEL_1.teacher.find((p) => p.id === 'classes')?.labelKey).toBe('classes')
  })

  it('accountant: Today · Payments · Invoices · Accounts, everywhere', () => {
    expect(hrefs('accountant')).toEqual(['/home', '/finance/payments', '/finance/invoices', '/finance/accounts'])
    expect(LEVEL_1.accountant.find((p) => p.id === 'invoices')?.count).toBe('invoicesToIssue')
    // A standing count carries no badge.
    expect(LEVEL_1.accountant.find((p) => p.id === 'accounts')?.count).toBeUndefined()
    const accounts = LEVEL_1.accountant.find((p) => p.id === 'accounts')!
    expect(accounts.labelKey).toBe('accounts')
    expect(accounts.wideLabelKey).toBeUndefined()
  })

  it('only the admin and the principal go down into a module', () => {
    expect(PERSONAS.filter((p) => hasModuleLevel(p))).toEqual(['admin', 'principal'])
    expect(hasModuleLevel(null)).toBe(false)
  })
})

describe('wideNavGroups: the rail and the sidebar', () => {
  it('admin, principal and teacher: their places, then Calendar and Settings below a rule', () => {
    expect(wide('admin')).toEqual([
      ['places', ['/home', '/academics', '/people', '/finance']],
      ['more', ['/calendar', '/settings']],
    ])
    expect(wide('principal')).toEqual([
      ['places', ['/home', '/academics', '/people']],
      ['more', ['/calendar', '/settings']],
    ])
    expect(wide('teacher')).toEqual([
      ['places', ['/home', '/academics/classrooms', '/academics/students', '/calendar']],
      ['more', ['/settings']],
    ])
    expect(wideNavGroups('admin').find((g) => g.id === 'more')?.separated).toBe(true)
  })

  it("accountant: their places with Finance's Payment plans and Fee setup under them, then Calendar and Settings", () => {
    expect(wide('accountant')).toEqual([
      ['places', ['/home', '/finance/payments', '/finance/invoices', '/finance/accounts', '/finance/agreements', '/finance/configuration/fee-structures']],
      ['more', ['/calendar', '/settings']],
    ])
    expect(wideNavGroups('accountant').some((g) => g.label)).toBe(false)
  })

  it('names each item by its full nav key: the dock name, or the wide one where it differs', () => {
    const keys = Object.fromEntries(wideNavGroups('accountant').flatMap((g) => g.items.map((i) => [i.id, i.labelKey])))
    expect(keys).toEqual({
      home: 'phoneTabs.today',
      payments: 'phoneTabs.payments',
      accounts: 'phoneTabs.accounts',
      invoices: 'phoneTabs.invoices',
      'finance:payment-plans': 'phoneTabs.paymentPlans',
      'finance:fee-setup': 'phoneTabs.feeSetup',
      calendar: 'sidebar.calendar',
      settings: 'sidebar.settings',
    })
  })

  it('gates each place like the dock does, and returns one stable array per persona', () => {
    const items = wideNavGroups('admin').flatMap((g) => g.items)
    const dock = dockNavGroups('admin')[0].items
    for (const id of ['home', 'academics', 'people', 'finance']) {
      expect(items.find((i) => i.id === id)?.permission).toEqual(dock.find((i) => i.id === id)?.permission)
    }
    expect(wideNavGroups('teacher')).toBe(wideNavGroups('teacher'))
  })
})

describe('MODULE_PLACES: the dock four are module sidebar items', () => {
  it('names the sidebar item each place is, with the same link', () => {
    for (const module of MODULES) {
      const items = getModuleConfig(module).groups.flatMap((g) => g.items)
      for (const place of MODULE_PLACES[module]) {
        if (!place.sidebarId) continue
        expect(items.find((i) => i.id === place.sidebarId)?.href, place.id).toBe(place.href)
      }
    }
  })

  it('every Needs you item lands on a module place that names its sidebar item', () => {
    for (const module of MODULES) {
      for (const [, placeId] of MODULE_NEEDS[module]) {
        expect(MODULE_PLACES[module].find((p) => p.id === placeId)?.sidebarId, placeId).toBeTruthy()
      }
    }
  })
})

describe('moduleLead', () => {
  it('is the first item that needs someone; an unknown one stops the search', () => {
    expect(moduleLead('academics', { classesNotMarked: 0, examsToPublish: 3 })).toEqual({ count: 3, placeId: 'academics:exams' })
    expect(moduleLead('academics', { examsToPublish: 3 })).toBeNull()
    expect(moduleLead('academics', { classesNotMarked: 0, examsToPublish: 0 })).toBeNull()
  })

  it('skips a place the person may not open', () => {
    expect(moduleLead('academics', { examsToPublish: 3 }, new Set(['academics:exams']))).toEqual({ count: 3, placeId: 'academics:exams' })
  })
})

describe('placeOwning and moduleOfPath', () => {
  it('lights the longest place that owns the path; Today owns only /home', () => {
    const teacher = LEVEL_1.teacher
    expect(placeOwning('/home', teacher)?.id).toBe('home')
    expect(placeOwning('/academics/classrooms/sec-1', teacher)?.id).toBe('classes')
    expect(placeOwning('/academics/exams', teacher)).toBeNull()
    expect(placeOwning('/finance/invoices/inv-1', LEVEL_1.admin)?.id).toBe('finance')
  })

  it('names the module of a path', () => {
    expect(moduleOfPath('/academics/students')).toBe('academics')
    expect(moduleOfPath('/finance')).toBe('finance')
    expect(moduleOfPath('/financed')).toBeNull()
    expect(moduleOfPath('/calendar')).toBeNull()
  })
})

describe('wideBadges (S7-09)', () => {
  const places = (persona: PhonePersona) => ({ kind: 'places' as const, moduleId: 'home', persona })
  const inModule = (moduleId: string) => ({ kind: 'module' as const, moduleId, persona: 'admin' as const })

  it("Level 1: each module place carries its lead; an unknown lead draws none, never the next item's", () => {
    expect([...wideBadges(places('admin'), { classesNotMarked: 0, examsToPublish: 2, staffCantSignIn: 4 })]).toEqual([['academics', 2], ['people', 4]])
    expect([...wideBadges(places('admin'), { examsToPublish: 2 })]).toEqual([])
  })

  it('Level 1: a counted place carries its own count; a zero draws none', () => {
    expect([...wideBadges(places('teacher'), { classesNotMarked: 3 })]).toEqual([['classes', 3]])
    expect([...wideBadges(places('accountant'), { invoicesToIssue: 0, accountsOverdue30: 7 })]).toEqual([])
    expect([...wideBadges(places('accountant'), { invoicesToIssue: 2 })]).toEqual([['invoices', 2]])
  })

  it('Level 2: every Needs you item on its sidebar item, unless the person may not open it', () => {
    const counts = { classesNotMarked: 6, examsToPublish: 2, accountsOverdue30: 1, invoicesToIssue: 5 }
    expect([...wideBadges(inModule('academics'), counts)]).toEqual([['classrooms', 6], ['exams', 2]])
    expect([...wideBadges(inModule('finance'), counts)]).toEqual([['student-accounts', 1], ['invoices', 5]])
    expect([...wideBadges(inModule('academics'), counts, new Set(['academics:classes']))]).toEqual([['classrooms', 6]])
  })

  it('Settings, Calendar and the portals draw none', () => {
    expect(wideBadges(inModule('settings'), { classesNotMarked: 6 }).size).toBe(0)
    expect(wideBadges({ kind: 'places', moduleId: 'home-student', persona: null }, { classesNotMarked: 6 }).size).toBe(0)
  })
})

describe("moduleNavGroups: a module's sidebar pages are the dock's places (FS-9)", () => {
  const labels = (m: Parameters<typeof moduleNavGroups>[0]) => moduleNavGroups(m).flatMap((g) => g.items.map((i) => i.label))
  it("Academics: the kit's four, Classes named Classes, no Calendar or School setup", () => {
    expect(labels('academics')).toEqual(['overview', 'students', 'classes', 'exams'])
    expect(moduleNavGroups('academics')[0].items.map((i) => i.id)).toEqual(['academics-home', 'students', 'classrooms', 'exams'])
  })
  it("Finance: the dock's four, then the kit's more pages that have a route", () => {
    expect(labels('finance')).toEqual(['overview', 'payments', 'invoices', 'accounts', 'paymentPlans', 'feeSetup'])
  })
  it('People: the dock\'s four', () => {
    expect(labels('people')).toEqual(['overview', 'staff', 'leave', 'attendance'])
  })
  it('People: Leave for the school\'s leaders and office staff, and for no one without a role', () => {
    const leave = moduleNavGroups('people')[0].items.find((i) => i.id === 'people-leave')!
    const offered = (role: string) => leave.visibleTo!({ globalRole: 'StandardUser', assignments: { s1: role } } as unknown as Parameters<NonNullable<typeof leave.visibleTo>>[0], 's1')
    expect(['Principal', 'VicePrincipal', 'Staff', 'Teacher', 'Accountant', 'Nurse', 'Counselor'].filter(offered)).toEqual(['Principal', 'VicePrincipal', 'Staff'])
    expect(leave.visibleTo!({ globalRole: 'StandardUser', assignments: {}, schoolRoles: { s1: [] } } as unknown as Parameters<NonNullable<typeof leave.visibleTo>>[0], 's1')).toBe(false)
  })
})
