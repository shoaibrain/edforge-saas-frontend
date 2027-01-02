/**
 * The v2 frame's places are the approved design's (places/nav.json, as the
 * prototype app draws them, app/host.js), less any place whose page is not
 * on uat yet. Each expectation below was read from the prototype app on a
 * phone and an iPad, role by role (design 2.0.7, 52a9dbf1).
 */
import { describe, expect, it, vi } from 'vitest'
import enNav from '../../../../../packages/i18n/src/locales/en/nav.json'
import neNav from '../../../../../packages/i18n/src/locales/ne/nav.json'
import NAV from '../nav-v2.json'
import { NAV_DESIGN, ON_UAT, modulePlaces, placeAtPath, rolePlaces, routeOnUat, todayRedirect, v2Lit, v2NavGroups, v2Role, v2Side, type V2Module, type V2Role } from '../nav-v2'
import { deriveDockV2 } from '../../lib/phone-dock'

const ids = (places: { id: string }[]) => places.map((p) => p.id)
const tabs = enNav.phoneTabs as Record<string, string>

const capture = vi.hoisted(() => ({ on: false }))
vi.mock('@edforge/abac', async (actual) => ({ ...(await actual<object>()), isSampleCapture: () => capture.on }))

import { setAssigned } from '../place-assignments'

describe('nav-v2.json', () => {
  it('is the copy from the locked design', () => {
    // 2.0.14; the design pin moves with its own change.
    expect(NAV_DESIGN).toBe('f3a68e9527f75f50ac31a22cddf349d7e7addda7')
  })

  it('every route the uat table moves or hides is one the design names', () => {
    const routes = new Set(Object.values(NAV.routes))
    expect(Object.keys(ON_UAT).filter((r) => !routes.has(r))).toEqual([])
  })
})

describe('v2Role', () => {
  const user = (role: string) => ({ globalRole: 'User', assignments: { s1: role } }) as never
  it.each([
    ['Principal', 'principal'],
    ['VicePrincipal', 'vice-principal'],
    ['Teacher', 'teacher'],
    ['Staff', 'staff'],
    ['Accountant', 'accountant'],
    ['Nurse', 'nurse'],
    ['Counselor', 'counselor'],
    ['Parent', 'parent'],
    ['Student', 'student'],
  ])('%s at the school sees the %s places', (role, expected) => {
    expect(v2Role(user(role), 's1')).toBe(expected)
  })

  it('a bus’s crew get the driver’s or helper’s places once their bus says which, and nothing before', () => {
    expect(v2Role(user('TransportCrew'), 's1')).toBeNull()
    setAssigned('s1', ['driver'])
    expect(v2Role(user('TransportCrew'), 's1')).toBe('driver')
    setAssigned('s1', ['helper'])
    expect(v2Role(user('TransportCrew'), 's1')).toBe('helper')
    setAssigned(null, [])
  })

  it('an organization admin is the admin, school or not; anyone else needs a school', () => {
    expect(v2Role({ globalRole: 'TenantAdmin', assignments: {} } as never, null)).toBe('admin')
    expect(v2Role(user('Teacher'), null)).toBeNull()
    expect(v2Role(null, 's1')).toBeNull()
  })
})

describe('rolePlaces: each role dock as the design lists it, Calendar last where docked (DK-15)', () => {
  it.each<[V2Role, string[]]>([
    ['admin', ['today', 'academics', 'people', 'finance']],
    ['principal', ['today', 'academics', 'people', 'calendar']],
    ['vice-principal', ['today', 'academics', 'people', 'calendar']],
    ['teacher', ['today', 'classes', 'students', 'calendar']],
    ['accountant', ['today', 'counter', 'accounts', 'calendar']],
    // Messages and the Health room have no page on uat yet, so they are not drawn.
    ['staff', ['today', 'leave', 'calendar']],
    ['nurse', ['today', 'students', 'calendar']],
    ['counselor', ['today', 'students', 'calendar']],
    ['parent', ['today', 'family-fees', 'calendar']],
    ['student', ['today', 'calendar']],
  ])('%s', (role, dock) => {
    const places = rolePlaces(role)
    expect(ids(places.dock)).toEqual(dock)
    if (role === 'admin') expect(ids(places.last)).toContain('calendar')
    else expect(places.dock.at(-1)?.id).toBe('calendar')
  })

  it('a module place in the dock opens the page the design opens: People opens Staff', () => {
    const people = rolePlaces('admin').dock.find((p) => p.id === 'people')!
    expect(people).toMatchObject({ module: 'people', href: '/people/staff', glyph: 'people' })
    expect(rolePlaces('admin').dock.find((p) => p.id === 'finance')).toMatchObject({ module: 'finance', href: '/finance' })
  })

  it("the accountant's Counter opens today's Take a payment until the new counter lands, with the design's till glyph", () => {
    expect(rolePlaces('accountant').dock.find((p) => p.id === 'counter')).toMatchObject({ href: '/finance/counter', glyph: 'n-counter', labelKey: 'counter' })
  })

  it("a family's Today and Fees open the family pages on uat, and its Calendar the child's attendance", () => {
    // Until the family Calendar is built for real schools; a trial build opens it at /calendar.
    expect(rolePlaces('parent').dock.map((p) => p.href)).toEqual(['/parent-portal', '/parent-portal/fees', '/parent-portal/attendance'])
  })

  it('sign-in lands on /home, so only a role whose Today is another page is sent on', () => {
    expect(todayRedirect('parent')).toBe('/parent-portal')
    for (const role of ['admin', 'principal', 'teacher', 'accountant', 'student'] as const) expect(todayRedirect(role)).toBeNull()
    expect(todayRedirect(null)).toBeNull()
  })

  it('more and the sidebar foot: Settings under the rule for everyone who has it, Messages once its page lands', () => {
    expect(ids(rolePlaces('admin').more)).toEqual([])
    expect(ids(rolePlaces('admin').last)).toEqual(['calendar', 'settings'])
    expect(ids(rolePlaces('student').last)).toEqual(['settings'])
    expect(ids(rolePlaces('accountant').more)).toEqual(['payments', 'bill-students', 'fee-setup', 'collections'])
    expect(ids(rolePlaces('accountant').last)).toEqual(['settings'])
  })

  it("every drawn place's English word is the design's word", () => {
    for (const role of Object.keys(NAV.personas) as V2Role[]) {
      const entries = [...NAV.personas[role].dock, ...NAV.personas[role].more] as { word?: string; place?: string; module?: string }[]
      for (const place of [...rolePlaces(role).dock, ...rolePlaces(role).more, ...rolePlaces(role).last]) {
        const entry = entries.find((e) => (e.module ?? e.place) === place.id)
        expect(tabs[place.labelKey], `${role} ${place.id}`).toBe(entry?.word)
      }
    }
  })
})

it('every word the frame draws is in Nepali too', () => {
  const ne = neNav.phoneTabs as Record<string, string>
  for (const role of Object.keys(NAV.personas) as V2Role[]) {
    const { dock, more, last } = rolePlaces(role)
    for (const place of [...dock, ...more, ...last]) expect(ne[place.labelKey], `${role} ${place.id}`).toBeTruthy()
  }
})

describe('modulePlaces', () => {
  it.each<[V2Module, string[]]>([
    ['academics', ['academics-overview', 'students', 'classes', 'exams']],
    // The fourth is Care or Trips, whichever the school runs; neither page is on uat yet.
    ['people', ['staff', 'leave', 'staff-attendance']],
    ['finance', ['finance-overview', 'counter', 'payments', 'accounts']],
  ])('%s', (module, dock) => {
    expect(ids(modulePlaces(module, 'admin').dock)).toEqual(dock)
  })

  it("every module place's English word is the design's word", () => {
    for (const module of Object.keys(NAV.modules) as V2Module[]) {
      const entries = NAV.modules[module].dock.flatMap((e) => ('choice' in e && e.choice ? e.choice : [e])) as { word?: string; place?: string }[]
      for (const place of modulePlaces(module, 'admin').dock) expect(tabs[place.labelKey], `${module} ${place.id}`).toBe(entries.find((e) => e.place === place.id)?.word)
    }
  })
})

describe("the capture build's sample school: every approved place is drawn", () => {
  const ROLES: V2Role[] = ['admin', 'principal', 'vice-principal', 'teacher', 'staff', 'accountant', 'nurse', 'counselor', 'parent', 'student']
  type Entry = { word?: string; place?: string; module?: string; choice?: Entry[] }
  const design = (entries: Entry[]) => entries.map((e) => e.choice?.[0] ?? e).map((e) => `${e.module ?? e.place}:${e.word}`).sort()
  const app = (places: { id: string; labelKey: string }[]) => places.map((p) => `${p.id}:${tabs[p.labelKey]}`).sort()

  it('every place of every role and module, under the design\'s word, in English and Nepali', () => {
    capture.on = true
    try {
      const ne = neNav.phoneTabs as Record<string, string>
      for (const role of ROLES) {
        const { dock, more, last } = rolePlaces(role)
        expect(app([...dock, ...more, ...last]), role).toEqual(design([...NAV.personas[role].dock, ...NAV.personas[role].more] as Entry[]))
        for (const module of ['academics', 'people', 'finance'] as const) {
          const places = modulePlaces(module, role)
          for (const place of [...dock, ...more, ...last, ...places.dock, ...places.more]) expect(ne[place.labelKey], `${role} ${place.id}`).toBeTruthy()
        }
      }
      expect(ids(modulePlaces('academics', 'admin').more)).toEqual(expect.arrayContaining(['timetable', 'inquiries', 'meeting-day', 'print']))
      expect(ids(rolePlaces('teacher').last)).toContain('messages')
    } finally {
      capture.on = false
    }
  })

  it('gives the people dock Trips where the school runs buses and no residence, and Care where it runs both', () => {
    capture.on = true
    try {
      const fourth = (held: string[]) => {
        const allowed = new Set(['today', 'people', 'finance', 'calendar', ...['staff', 'leave', 'staff-attendance', ...held].map((id) => `people:${id}`)])
        const dock = deriveDockV2('/people/staff', {}, 'admin', new Map(), { allowed })
        return dock.level === 'module' ? dock.places.map((p) => p.id).slice(3) : dock.level
      }
      expect(fourth(['trips-today'])).toEqual(['trips-today'])
      expect(fourth(['care', 'trips-today'])).toEqual(['care'])
      expect(fourth([])).toEqual([])
      expect(v2Side('/people/staff', 'admin').or).toMatchObject({ 'people:care': 'people:trips-today' })
      expect(v2NavGroups('admin')[0]!.items.map((i) => i.id)).toEqual(expect.arrayContaining(['people:care', 'people:trips-today']))
    } finally {
      capture.on = false
    }
  })

  it('outside it, a place with no page on uat is never drawn, in any role, module or nav group', () => {
    const hidden = (href: string) => Object.entries(ON_UAT).some(([route, to]) => to === null && route === href)
    for (const role of ROLES) {
      const groups = v2NavGroups(role).flatMap((g) => g.items)
      expect(groups.filter((i) => hidden(i.href)).map((i) => i.id), role).toEqual([])
    }
    expect(ids(rolePlaces('teacher').last)).not.toContain('messages')
  })
})

describe('v2Lit: which dock a page draws, and what it lights (app/host.js litFor)', () => {
  it.each<[V2Role, string, ReturnType<typeof v2Lit>]>([
    ['admin', '/home', { place: 'today' }],
    ['admin', '/calendar', { place: 'calendar' }],
    ['admin', '/people/staff', { module: 'people', place: 'staff' }],
    ['admin', '/people/staff/st-1/edit', { module: 'people', place: 'staff' }],
    ['admin', '/people/leave', { module: 'people', place: 'leave' }],
    ['admin', '/people/attendance', { module: 'people', place: 'staff-attendance' }],
    ['admin', '/finance', { module: 'finance', place: 'finance-overview' }],
    ['admin', '/finance/payments', { module: 'finance', place: 'payments' }],
    ['admin', '/finance/invoices/inv-1', { module: 'finance', place: 'accounts' }],
    ['admin', '/academics/students', { module: 'academics', place: 'students' }],
    ['principal', '/academics', { module: 'academics', place: 'academics-overview' }],
    ['principal', '/academics/students/stu-1', { module: 'academics', place: 'students' }],
    ['principal', '/academics/exams/plan', { module: 'academics', place: 'exams' }],
    ['principal', '/finance/payments', { place: null }],
    ['teacher', '/academics/classrooms', { place: 'classes' }],
    ['teacher', '/academics/classrooms/sec-1', { place: 'classes' }],
    ['teacher', '/academics/students', { place: 'students' }],
    ['nurse', '/academics/students/stu-1', { place: 'students' }],
    ['accountant', '/finance/accounts/stu-1', { place: 'accounts' }],
    ['accountant', '/finance/invoices', { place: 'accounts' }],
    ['accountant', '/finance/reports/collections', { place: 'collections' }],
    // Payments is the accountant's own, under the rule: their dock, nothing in it lit.
    ['accountant', '/finance/payments', { place: 'payments' }],
    ['parent', '/parent-portal', { place: 'today' }],
    ['parent', '/parent-portal/grades', { place: 'today' }],
    ['parent', '/parent-portal/fees', { place: 'family-fees' }],
    ['parent', '/parent-portal/attendance', { place: 'calendar' }],
    // The school's setup pages keep their addresses and sit under Settings.
    ['admin', '/academics/setup/year', { place: 'settings' }],
    ['admin', '/academics/setup/day', { place: 'settings' }],
    ['principal', '/academics/setup/classes', { place: 'settings' }],
    ['principal', '/academics/setup/rooms', { place: 'settings' }],
    // Office staff open their own leave there.
    ['staff', '/people/leave', { place: 'leave' }],
  ])('%s on %s', (role, path, lit) => {
    expect(v2Lit(path, role)).toEqual(lit)
  })

  it('a fixed segment beats a parameter: /academics/students/new is Admit, under Students', () => {
    expect(placeAtPath('/academics/students/new', 'principal')).toBe('admit')
    expect(placeAtPath('/academics/students/stu-1', 'principal')).toBe('student-record')
  })

  it('a page with no place on uat lights nothing', () => {
    expect(placeAtPath('/messages', 'student')).toBeNull()
    expect(routeOnUat('messages', 'student')).toBeNull()
  })
})

describe('v2NavGroups', () => {
  it("names every place the role's frame can draw, a module's as module:place, for the ABAC filter", () => {
    const items = v2NavGroups('principal')[0].items.map((i) => i.id)
    expect(items).toEqual(expect.arrayContaining(['today', 'academics', 'people', 'calendar', 'settings', 'academics:students', 'people:staff']))
    expect(items).not.toContain('finance:counter')
    expect(v2NavGroups('principal')).toBe(v2NavGroups('principal'))
  })

  it('the vice principal never has a money place (R-9)', () => {
    const items = v2NavGroups('vice-principal')[0].items.map((i) => i.id)
    expect(items.filter((id) => /finance|counter|payments|accounts/.test(id))).toEqual([])
  })
})

describe('pages on trial', () => {
  it('opens the Residence pages only on a build marked for uat, and never the health room', () => {
    for (const place of ['care', 'rooms', 'night-attendance']) {
      expect(routeOnUat(place, 'warden', false, false)).toBeNull()
      expect(routeOnUat(place, 'warden', false, true)).toMatch(/^\/people\/residence/)
    }
    expect(routeOnUat('sick-bay', 'admin', false, true)).toBeNull()
  })
})

describe('bus pages on trial', () => {
  it('opens the office, driver and helper pages only on a build marked for uat, behind acadBusPages', () => {
    for (const [place, role] of [['trips-today', 'admin'], ['buses', 'admin'], ['drive-mode', 'driver'], ['helper-trip', 'helper']] as const) {
      expect(routeOnUat(place, role, false, false)).toBeNull()
      expect(routeOnUat(place, role, false, true)).toMatch(/^\/people\/transport/)
    }
  })

  it('every bus place waits for the switch', async () => {
    vi.stubEnv('PUBLIC_UAT_PAGES', 'on')
    vi.resetModules()
    const nav = await import('../nav-v2')
    const places = [...nav.modulePlaces('people', 'admin').dock, ...nav.modulePlaces('people', 'admin').more, ...nav.rolePlaces('driver').dock, ...nav.rolePlaces('helper').dock]
    const bus = places.filter((p) => p.href.startsWith('/people/transport'))
    expect(bus.map((p) => p.id)).toEqual(expect.arrayContaining(['buses', 'drive-mode', 'helper-trip']))
    expect(bus.filter((p) => p.requiresAcadFlag !== 'acadBusPages')).toEqual([])
    vi.unstubAllEnvs()
  })
})
