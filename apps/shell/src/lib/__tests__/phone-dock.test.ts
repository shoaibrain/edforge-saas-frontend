import { describe, expect, it } from 'vitest'
import type { PhonePersona } from '../phone-persona'
import { deriveDock, deriveDockV2, dockDrawsPeopleCount, dockDrawsStaffCount, dockNavGroups, pushedFor, pushedParent, type DockCounts, type DockEnv, type DockModel } from '../phone-dock'
import type { V2Role } from '../../config/nav-v2'

type Level<L extends DockModel['level']> = Extract<DockModel, { level: L }>

function dock(path: string, persona: PhonePersona | null, search: Record<string, unknown> = {}, counts?: DockCounts, env?: DockEnv) {
  return deriveDock(path, search, persona, counts, env)
}

const ids = (model: DockModel) => ('places' in model ? model.places.map((p) => p.id) : [])

describe('deriveDock: spec §4.2, one row per persona and route', () => {
  it.each([
    ['admin', '/home'],
    ['admin', '/'],
  ] as const)('%s at %s: Level 1, Today, Academics, People, Finance, Today active', (persona, path) => {
    const model = dock(path, persona)
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(['home', 'academics', 'people', 'finance'])
    expect((model as Level<'root'>).activeId).toBe('home')
  })

  it('a principal at /home: Level 1, Today, Academics, People, with no Finance place (P-4)', () => {
    const model = dock('/home', 'principal')
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(['home', 'academics', 'people'])
    expect((model as Level<'root'>).activeId).toBe('home')
  })

  it.each([
    ['admin', '/academics', 'academics:overview'],
    ['principal', '/academics', 'academics:overview'],
    ['admin', '/academics/students', 'academics:students'],
    ['admin', '/academics/students/stu-1', 'academics:students'],
    ['principal', '/academics/classrooms', 'academics:classes'],
    ['admin', '/academics/exams', 'academics:exams'],
    ['admin', '/academics/exams/exam-1', 'academics:exams'],
    ['admin', '/academics/curriculum', 'academics:overview'],
    ['principal', '/academics/curriculum/grade-5', 'academics:overview'],
  ] as const)('%s at %s: Level 2 Academics, %s active', (persona, path, active) => {
    const model = dock(path, persona) as Level<'module'>
    expect(model.level).toBe('module')
    expect(model.module).toBe('academics')
    expect(ids(model)).toEqual(['academics:overview', 'academics:students', 'academics:classes', 'academics:exams'])
    expect(model.activeId).toBe(active)
  })

  it.each([
    ['admin', '/finance', 'finance:overview'],
    ['principal', '/finance/payments', 'finance:payments'],
    ['admin', '/finance/invoices', 'finance:invoices'],
    ['principal', '/finance/invoices', 'finance:invoices'],
    ['admin', '/finance/invoices/inv-9', 'finance:invoices'],
    ['admin', '/finance/accounts', 'finance:accounts'],
    ['principal', '/finance/accounts/acc-1', 'finance:accounts'],
  ] as const)('%s at %s: Level 2 Finance, %s active', (persona, path, active) => {
    const model = dock(path, persona) as Level<'module'>
    expect(model.level).toBe('module')
    expect(model.module).toBe('finance')
    expect(ids(model)).toEqual(['finance:overview', 'finance:payments', 'finance:invoices', 'finance:accounts'])
    expect(model.activeId).toBe(active)
  })

  it.each([
    ['admin', '/people', 'people:overview'],
    ['principal', '/people/staff', 'people:staff'],
    ['admin', '/people/staff/st-1', 'people:staff'],
    ['admin', '/people/leave', 'people:leave'],
    ['admin', '/people/attendance', 'people:attendance'],
    ['principal', '/people/attendance', 'people:attendance'],
  ] as const)('%s at %s: Level 2 People, %s active', (persona, path, active) => {
    const model = dock(path, persona) as Level<'module'>
    expect(model.level).toBe('module')
    expect(model.module).toBe('people')
    expect(ids(model)).toEqual(['people:overview', 'people:staff', 'people:leave', 'people:attendance'])
    expect(model.activeId).toBe(active)
  })

  it.each([
    ['/home', 'home'],
    ['/academics/classrooms', 'classes'],
    ['/academics/students', 'students'],
    ['/academics/students/stu-1', 'students'],
    ['/calendar', 'calendar'],
    ['/academics', null],
    ['/academics/exams', null],
    ['/finance', null],
    ['/schools', null],
  ] as const)('teacher at %s: Level 1 Today, Classes, Students, Calendar; %s active; never a module level', (path, active) => {
    const model = dock(path, 'teacher') as Level<'root'>
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(['home', 'classes', 'students', 'calendar'])
    expect(model.activeId).toBe(active)
  })

  it.each([
    ['/home', 'home'],
    ['/finance/payments', 'payments'],
    ['/finance/accounts', 'accounts'],
    ['/finance/accounts/acc-1', 'accounts'],
    ['/finance/invoices', 'invoices'],
    ['/finance', null],
  ] as const)('accountant at %s: Level 1 Today, Payments, Invoices, Accounts; %s active; never a module level', (path, active) => {
    const model = dock(path, 'accountant') as Level<'root'>
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(['home', 'payments', 'invoices', 'accounts'])
    expect(model.activeId).toBe(active)
  })

  it.each([
    ['admin', '/academics/classrooms/cls-1', '/academics/classrooms'],
    ['teacher', '/academics/classrooms/cls-1', '/academics/classrooms'],
    ['accountant', '/academics/classrooms/cls-1', '/academics/classrooms'],
    [null, '/academics/classrooms/cls-1', '/academics/classrooms'],
    ['admin', '/academics/calendar', '/home'],
    ['admin', '/settings', '/home'],
    ['admin', '/settings/security', '/settings'],
    ['admin', '/academics/setup/day', '/academics'],
    ['principal', '/academics/setup/year', '/academics'],
    ['admin', '/finance/configuration/fee-structures', '/finance'],
    ['accountant', '/finance/configuration', '/finance'],
    ['admin', '/settings/organization/access', '/settings'],
    ['admin', '/settings/organization/roles', '/settings'],
  ] as const)('%s at %s: pushed, back to %s', (persona, path, parent) => {
    expect(dock(path, persona)).toEqual({ level: 'pushed', parent })
  })

  it.each([['principal'], ['admin']] as const)('%s on the calendar keeps the dock with Today lit; the bar says ‹ Today', (persona) => {
    const model = dock('/calendar', persona) as Level<'root'>
    expect(model.level).toBe('root')
    expect(model.activeId).toBe('home')
    expect(pushedFor('/calendar', persona)).toBe('/home')
  })

  it('a persona with no places on the calendar still goes back to Today', () => {
    expect(dock('/calendar', null)).toEqual({ level: 'pushed', parent: '/home' })
  })

  it.each([
    ['/academics/classrooms/cls-1', { mode: 'attendance' }],
    ['/academics/classrooms/cls-1', { mode: 'marks' }],
    ['/academics/exams/exam-1', { tab: 'marks' }],
    ['/finance/counter', {}],
    ['/people/attendance', { mode: 'mark' }],
    ['/academics/students/new', {}],
    ['/academics/classrooms/create', {}],
    ['/people/staff/st-1/edit', {}],
  ] as const)('any persona on the task screen %s %o: hidden', (path, search) => {
    for (const persona of ['admin', 'principal', 'teacher', 'accountant', null] as const) {
      expect(dock(path, persona, search)).toEqual({ level: 'hidden' })
    }
  })
})

describe('deriveDock rules', () => {
  it('the active place is the longest prefix: Students owns its records, not Overview', () => {
    expect((dock('/academics/students/stu-1/guardians', 'admin') as Level<'module'>).activeId).toBe('academics:students')
    expect((dock('/finance/payments/history', 'admin') as Level<'module'>).activeId).toBe('finance:payments')
  })

  it('a module route outside its four places makes Overview active', () => {
    for (const [path, overview] of [
      ['/academics/curriculum', 'academics:overview'],
      ['/academics/timetable', 'academics:overview'],
      ['/academics/subjects', 'academics:overview'],
      ['/finance/fee-structures', 'finance:overview'],
      ['/finance/reports', 'finance:overview'],
      ['/people/departments', 'people:overview'],
    ] as const) {
      expect((dock(path, 'admin') as Level<'module'>).activeId).toBe(overview)
    }
  })

  it('a classroom list sibling (create) is not a pushed record', () => {
    expect(pushedParent('/academics/classrooms/create')).toBeNull()
    expect(pushedParent('/academics/classrooms')).toBeNull()
  })

  it('the old report-card URL (deleted, S2-07) is no longer a list sibling: it redirects before the dock sees it', () => {
    expect(pushedParent('/academics/classrooms/sec-1')).toBe('/academics/classrooms')
  })

  it('a saved roll is pushed from its class; while being taken it is a task with no dock', () => {
    const roll = '/academics/classrooms/sec-1/attendance'
    expect(pushedParent(roll)).toBe('/academics/classrooms/sec-1')
    for (const role of ['admin', 'teacher'] as const) {
      expect(deriveDockV2(roll, { saved: 1 }, role)).toEqual({ level: 'pushed', parent: '/academics/classrooms/sec-1' })
      expect(deriveDockV2(roll, {}, role)).toEqual({ level: 'hidden' })
    }
    expect(dock(roll, 'teacher', { saved: 1 })).toEqual({ level: 'pushed', parent: '/academics/classrooms/sec-1' })
  })

  it('a trailing slash changes nothing', () => {
    expect(dock('/academics/students/', 'admin')).toEqual(dock('/academics/students', 'admin'))
    expect(dock('', 'admin')).toEqual(dock('/home', 'admin'))
  })

  it('an admin outside every module (the Schools hub) is on Level 1 with no place active', () => {
    const model = dock('/schools', 'admin') as Level<'root'>
    expect(model.level).toBe('root')
    expect(model.activeId).toBeNull()
  })

  it('the open keyboard, or a screen that asks, hides the dock', () => {
    expect(dock('/home', 'admin', {}, {}, { keyboardOpen: true })).toEqual({ level: 'hidden' })
    expect(dock('/academics/students', 'admin', {}, {}, { hideTabBar: true })).toEqual({ level: 'hidden' })
    expect(dock('/academics/classrooms/cls-1', 'teacher', {}, {}, { keyboardOpen: true })).toEqual({ level: 'hidden' })
  })

  it('students and parents keep their portal dock', () => {
    expect(dock('/home', null)).toEqual({ level: 'portal' })
    expect(dock('/academics/grades', null)).toEqual({ level: 'portal' })
  })

  it("the switcher lists the persona's Level 1 places, with no badges", () => {
    expect((dock('/finance/payments', 'admin') as Level<'module'>).switcher.map((p) => p.id)).toEqual(['home', 'academics', 'people', 'finance'])
    const model = dock('/academics/students', 'principal', {}, { classesNotMarked: 3, staffCantSignIn: 2 }) as Level<'module'>
    expect(model.switcher.map((p) => p.id)).toEqual(['home', 'academics', 'people'])
    expect(model.switcher.every((p) => p.badge === 0)).toBe(true)
  })
})

describe('deriveDock badges', () => {
  const counts = { classesNotMarked: 4, staffCantSignIn: 6, invoicesToIssue: 2, examsToPublish: 1, accountsOverdue30: 9 }
  const badges = (model: DockModel) => Object.fromEntries(('places' in model ? model.places : []).map((p) => [p.id, p.badge]))

  it('Level 1 of a school lead carries each module its count; Today has none', () => {
    expect(badges(dock('/home', 'admin', {}, counts))).toEqual({ home: 0, academics: 4, people: 6, finance: 9 })
  })

  it('the active place never carries its badge', () => {
    expect(badges(dock('/academics', 'admin', {}, counts))['academics:classes']).toBe(4)
    expect(badges(dock('/academics/classrooms', 'admin', {}, counts))['academics:classes']).toBe(0)
    expect(badges(dock('/people', 'admin', {}, counts))['people:staff']).toBe(6)
    expect(badges(dock('/people/staff', 'admin', {}, counts))['people:staff']).toBe(0)
  })

  it('an unknown count draws nothing, and a negative one is never drawn', () => {
    expect(badges(dock('/home', 'admin'))).toEqual({ home: 0, academics: 0, people: 0, finance: 0 })
    expect(badges(dock('/home', 'teacher', {}, { classesNotMarked: -2 }))).toEqual({ home: 0, classes: 0, students: 0, calendar: 0 })
  })

  it('a teacher sees their own classes not marked on Classes', () => {
    expect(badges(dock('/home', 'teacher', {}, { classesNotMarked: 2 }))).toEqual({ home: 0, classes: 2, students: 0, calendar: 0 })
  })

  it('the Schools hub spans every school, so no module carries a badge there (P-6, S12-05)', () => {
    expect(badges(dock('/schools', 'admin', {}, counts))).toEqual({ home: 0, academics: 0, people: 0, finance: 0 })
    expect(badges(dock('/schools/', 'admin', {}, counts))).toEqual({ home: 0, academics: 0, people: 0, finance: 0 })
    // leaving the hub brings them back
    expect(badges(dock('/home', 'admin', {}, counts))).toEqual({ home: 0, academics: 4, people: 6, finance: 9 })
  })
})

describe('deriveDock badges: one figure per module on both levels (§4.5, #777 QA P-1, P-2)', () => {
  const badges = (model: DockModel) => Object.fromEntries(('places' in model ? model.places : []).map((p) => [p.id, p.badge]))
  const level1 = (counts: DockCounts) => badges(dock('/home', 'admin', {}, counts))
  const level2 = (path: string, counts: DockCounts) => badges(dock(path, 'admin', {}, counts))

  it('the lead item moves to its place on Level 2, and no other place in the module carries one', () => {
    const counts = { classesNotMarked: 4, examsToPublish: 10 }
    expect(level1(counts).academics).toBe(4)
    expect(level2('/academics', counts)).toEqual({ 'academics:overview': 0, 'academics:students': 0, 'academics:classes': 4, 'academics:exams': 0 })
  })

  it('with every class marked, the next item leads on both levels', () => {
    const counts = { classesNotMarked: 0, examsToPublish: 10 }
    expect(level1(counts).academics).toBe(10)
    expect(level2('/academics', counts)).toEqual({ 'academics:overview': 0, 'academics:students': 0, 'academics:classes': 0, 'academics:exams': 10 })
  })

  it('a lead item the shell cannot know yet leaves the module with no badge on either level, not the next item', () => {
    const counts = { examsToPublish: 10 }
    expect(level1(counts).academics).toBe(0)
    expect(Object.values(level2('/academics', counts)).every((n) => n === 0)).toBe(true)
  })

  it('a place the role may not open is passed over', () => {
    const allowed = new Set(dockNavGroups('principal').flatMap((g) => g.items.map((i) => i.id)).filter((id) => id !== 'academics:classes'))
    expect(badges(dock('/home', 'principal', {}, { examsToPublish: 10 }, { allowed })).academics).toBe(10)
  })

  it('Finance: accounts overdue more than 30 days leads; unknown (an older server), neither level shows draft invoices instead', () => {
    const counts = { invoicesToIssue: 213 }
    expect(level1(counts).finance).toBe(0)
    expect(Object.values(level2('/finance', counts)).every((n) => n === 0)).toBe(true)
    // With the count, Accounts leads, then drafts once nobody is overdue.
    expect(level2('/finance', { accountsOverdue30: 9, invoicesToIssue: 213 })).toMatchObject({ 'finance:accounts': 9, 'finance:invoices': 0 })
    expect(level2('/finance', { accountsOverdue30: 0, invoicesToIssue: 213 })).toMatchObject({ 'finance:accounts': 0, 'finance:invoices': 213 })
    expect(level1({ accountsOverdue30: 0, invoicesToIssue: 213 }).finance).toBe(213)
    expect(level1({ accountsOverdue30: 280, invoicesToIssue: 213 }).finance).toBe(280)
  })

  it("the accountant's Invoices carries the drafts to issue; a standing count (accounts overdue) draws nothing", () => {
    expect(badges(dock('/home', 'accountant', {}, { accountsOverdue30: 9, invoicesToIssue: 2 }))).toEqual({ home: 0, payments: 0, invoices: 2, accounts: 0 })
    expect(badges(dock('/home', 'accountant', {}, {}))).toEqual({ home: 0, payments: 0, invoices: 0, accounts: 0 })
  })
})

describe('deriveDock and the sidebar ABAC filter', () => {
  /** What `useSecureNavGroups(dockNavGroups(persona))` leaves, as the dock reads it. */
  const allowedExcept = (persona: PhonePersona, hidden: string[]) =>
    new Set(dockNavGroups(persona).flatMap((g) => g.items.map((i) => i.id)).filter((id) => !hidden.includes(id)))

  it('a principal without billing sees no Finance place, and no Finance in the switcher', () => {
    const allowed = allowedExcept('principal', ['finance', 'finance:overview', 'finance:payments', 'finance:invoices', 'finance:accounts'])
    expect(ids(dock('/home', 'principal', {}, {}, { allowed }))).toEqual(['home', 'academics', 'people'])
    const model = dock('/academics', 'principal', {}, {}, { allowed }) as Level<'module'>
    expect(model.switcher.map((p) => p.id)).toEqual(['home', 'academics', 'people'])
  })

  it('a module place the role cannot open is left out of Level 2', () => {
    const allowed = allowedExcept('admin', ['academics:exams'])
    expect(ids(dock('/academics', 'admin', {}, {}, { allowed }))).toEqual(['academics:overview', 'academics:students', 'academics:classes'])
  })

  it('staff attendance needs the school feature: without it, People has three places', () => {
    const allowed = allowedExcept('admin', ['people:attendance'])
    expect(ids(dock('/people/leave', 'admin', {}, {}, { allowed }))).toEqual(['people:overview', 'people:staff', 'people:leave'])
  })

  it('a module with no place the role may open falls back to Level 1', () => {
    const allowed = allowedExcept('admin', ['finance', 'finance:overview', 'finance:payments', 'finance:invoices', 'finance:accounts'])
    const model = dock('/finance/payments', 'admin', {}, {}, { allowed }) as Level<'root'>
    expect(model.level).toBe('root')
    expect(model.activeId).toBeNull()
  })

  it('a teacher without the students permission keeps Today alone', () => {
    const allowed = allowedExcept('teacher', ['classes', 'students'])
    expect(ids(dock('/home', 'teacher', {}, {}, { allowed }))).toEqual(['home', 'calendar'])
  })
})

describe('dockNavGroups', () => {
  it('hands every place of the persona to the sidebar filter, gated like the sidebar items', () => {
    const lead = dockNavGroups('admin')[0].items
    expect(lead.map((i) => i.id)).toEqual([
      'home',
      'academics',
      'people',
      'finance',
      'academics:overview',
      'academics:students',
      'academics:classes',
      'academics:exams',
      'finance:overview',
      'finance:payments',
      'finance:invoices',
      'finance:accounts',
      'people:overview',
      'people:staff',
      'people:leave',
      'people:attendance',
    ])
    expect(lead.find((i) => i.id === 'people:attendance')).toMatchObject({ requiresSchoolFeature: 'staffAttendance', requiresActiveSchool: true })
    expect(lead.find((i) => i.id === 'finance:invoices')?.permission).toEqual({ action: 'view', resource: 'billing' })
    expect(lead.find((i) => i.id === 'home')?.permission).toBeUndefined()
    expect(dockNavGroups('teacher')[0].items.map((i) => i.id)).toEqual(['home', 'classes', 'students', 'calendar'])
    expect(dockNavGroups('accountant')[0].items.map((i) => i.id)).toEqual(['home', 'payments', 'invoices', 'accounts'])
  })

  it('returns one stable array per persona, since the filter memoizes on it', () => {
    expect(dockNavGroups('principal')).toBe(dockNavGroups('principal'))
    expect(dockNavGroups('principal')).not.toBe(dockNavGroups('admin'))
  })
})

describe('deriveDockV2: the design app\'s docks (app/host.js on 2.0.1)', () => {
  const v2 = (path: string, role: V2Role, needs?: ReadonlyMap<string, number>, env?: DockEnv, search: Record<string, unknown> = {}) => deriveDockV2(path, search, role, needs, env)
  const lit = (model: DockModel) => ('activeId' in model ? model.activeId : undefined)

  it.each([
    ['admin', '/home', ['today', 'academics', 'people', 'finance'], 'today'],
    ['principal', '/home', ['today', 'academics', 'people', 'calendar'], 'today'],
    ['vice-principal', '/home', ['today', 'academics', 'people', 'calendar'], 'today'],
    ['teacher', '/home', ['today', 'classes', 'students', 'calendar'], 'today'],
    ['accountant', '/home', ['today', 'counter', 'accounts', 'calendar'], 'today'],
    // A staff member's own leave has no page yet, and the school's leave refuses them.
    ['staff', '/home', ['today', 'leave', 'calendar'], 'today'],
    ['nurse', '/home', ['today', 'students', 'calendar'], 'today'],
    ['counselor', '/home', ['today', 'students', 'calendar'], 'today'],
    ['student', '/home', ['today', 'calendar'], 'today'],
    ['parent', '/parent-portal', ['today', 'family-fees', 'calendar'], 'today'],
  ] as const)('%s at %s: its own places as the design lists them, what is on uat only', (role, path, places, active) => {
    const model = v2(path, role)
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(places)
    expect(lit(model)).toBe(active)
  })

  it('a role with Calendar in its dock lights it on the calendar, never a pushed dock', () => {
    for (const role of ['principal', 'vice-principal', 'teacher', 'accountant', 'staff', 'nurse', 'counselor', 'student'] as const) {
      const model = v2('/calendar', role)
      expect(model.level, role).toBe('root')
      expect(ids(model).at(-1), role).toBe('calendar')
      expect(lit(model), role).toBe('calendar')
    }
  })

  it('a module of the role\'s dock: Today and the module\'s places on uat, the page lit', () => {
    const staff = v2('/people/staff', 'admin') as Level<'module'>
    expect(staff.level).toBe('module')
    expect(staff.module).toBe('people')
    // Care (or Trips) joins when the Residence pages land on uat: a place opens something that works.
    expect(ids(staff)).toEqual(['staff', 'leave', 'staff-attendance'])
    expect(staff.activeId).toBe('staff')
    expect(staff.switcher.map((p) => p.id)).toContain('people')
    const accounts = v2('/finance/accounts', 'admin') as Level<'module'>
    expect(ids(accounts)).toEqual(['finance-overview', 'counter', 'payments', 'accounts'])
    expect(accounts.activeId).toBe('accounts')
    const exams = v2('/academics/exams', 'principal') as Level<'module'>
    expect(ids(exams)).toEqual(['academics-overview', 'students', 'classes', 'exams'])
    expect(exams.activeId).toBe('exams')
  })

  it('the admin\'s calendar keeps the root dock with nothing lit, and Go to still lists it', () => {
    const model = v2('/calendar', 'admin') as Level<'root'>
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(['today', 'academics', 'people', 'finance'])
    expect(lit(model)).toBeNull()
    expect(model.goTo.map((p) => p.id)).toContain('calendar')
    const module = v2('/academics/students', 'admin') as Level<'module'>
    expect(module.switcher.map((p) => p.id)).toContain('calendar')
  })

  it('a module the role reaches only from More keeps the root dock with nothing lit (principal on Finance)', () => {
    const model = v2('/finance/accounts', 'principal')
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(['today', 'academics', 'people', 'calendar'])
    expect(lit(model)).toBeNull()
  })

  it('a teacher\'s classes are a root place of theirs, not the Academics module', () => {
    const model = v2('/academics/classrooms', 'teacher')
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(['today', 'classes', 'students', 'calendar'])
    expect(lit(model)).toBe('classes')
  })

  it("a teacher or office staff member on Staff sees Staff and Leave, never the staff register, Care or Trips", () => {
    for (const role of ['teacher', 'staff'] as const) {
      const model = v2('/people/staff', role)
      expect(model.level).toBe('module')
      expect(ids(model)).toEqual(['staff', 'leave'])
      expect(lit(model)).toBe('staff')
    }
  })

  it.each([
    ['teacher', ['today', 'classes', 'students', 'calendar']],
    ['accountant', undefined],
    ['nurse', undefined],
    ['counselor', undefined],
  ] as const)('a %s on Leave keeps their own places with none lit, as the design draws it', (role, places) => {
    const model = v2('/people/leave', role)
    expect(model.level).toBe('root')
    expect(ids(model)).toEqual(places ?? ids(v2('/home', role)))
    expect(lit(model)).toBeNull()
  })

  it.each(['year', 'day', 'classes', 'rooms'])('the %s setup page goes back to Settings', (page) => {
    for (const role of ['admin', 'principal'] as const) expect(v2(`/academics/setup/${page}`, role)).toEqual({ level: 'pushed', parent: '/settings' })
  })

  it('a family is never shown the People places', () => {
    expect(v2('/people/staff', 'parent').level).toBe('root')
  })

  it('the vice principal never gets a money place, even on a Finance page (R-9)', () => {
    const model = v2('/finance/payments', 'vice-principal')
    expect(model.level).toBe('root')
    expect(ids(model)).not.toContain('finance')
    expect(lit(model)).toBeNull()
  })

  it('the counter and a task have no dock; nor does an open keyboard or a page that hides it', () => {
    expect(v2('/finance/counter', 'accountant').level).toBe('hidden')
    expect(v2('/home', 'admin', undefined, { keyboardOpen: true }).level).toBe('hidden')
    expect(v2('/home', 'admin', undefined, { hideTabBar: true }).level).toBe('hidden')
  })

  it('a place the sidebar\'s rights filter takes away leaves the dock too', () => {
    const allowed = new Set(['today', 'people'])
    expect(ids(v2('/home', 'admin', undefined, { allowed }))).toEqual(['today', 'people'])
    const module = v2('/people/leave', 'admin', undefined, { allowed: new Set(['people', 'people:staff', 'people:leave']) })
    expect(ids(module)).toEqual(['staff', 'leave'])
  })

  it('badges: each figure on its own place, the lit one too; none on a module\'s places', () => {
    const needs = new Map([['classes', 2], ['people', 3]])
    const badge = (model: DockModel, id: string) => ('places' in model ? model.places.find((p) => p.id === id)?.badge : undefined)
    expect(badge(v2('/home', 'teacher', needs), 'classes')).toBe(2)
    const classes = v2('/academics/classrooms', 'teacher', needs)
    expect(lit(classes)).toBe('classes')
    expect(badge(classes, 'classes')).toBe(2)
    for (const role of ['admin', 'principal', 'vice-principal'] as const) expect(badge(v2('/home', role, needs), 'people'), role).toBe(3)
    // Academics has no figure of its own, and a module's places carry none.
    expect(badge(v2('/home', 'principal', needs), 'academics')).toBe(0)
    const staff = v2('/people/staff', 'admin', needs)
    expect('places' in staff && staff.places.every((p) => p.badge === 0)).toBe(true)
  })

})

describe('dockDrawsStaffCount: the staff read only where a badge can show it', () => {
  it('draws it on Today and in People away from the staff list', () => {
    expect(dockDrawsStaffCount('/home', {}, 'admin')).toBe(true)
    expect(dockDrawsStaffCount('/people', {}, 'admin')).toBe(true)
    expect(dockDrawsStaffCount('/people/leave', {}, 'principal')).toBe(true)
  })

  it('draws it nowhere on the staff list, whose own place is lit', () => {
    expect(dockDrawsStaffCount('/people/staff', {}, 'admin')).toBe(false)
  })

  it('draws it nowhere when the dock is hidden, or for someone without the place', () => {
    expect(dockDrawsStaffCount('/home', {}, 'admin', { hideTabBar: true })).toBe(false)
    expect(dockDrawsStaffCount('/home', {}, 'teacher')).toBe(false)
    expect(dockDrawsStaffCount('/home', {}, 'admin', { allowed: new Set(['home']) })).toBe(false)
  })
})

describe('dockDrawsPeopleCount: the waiting leave is read only where the v2 dock can show it', () => {
  it('reads it at the top level', () => {
    expect(dockDrawsPeopleCount('/home', {}, 'admin')).toBe(true)
    expect(dockDrawsPeopleCount('/calendar', {}, 'principal')).toBe(true)
  })

  it('leaves it out inside a module, whose places carry no badge', () => {
    expect(dockDrawsPeopleCount('/academics/students', {}, 'admin')).toBe(false)
    expect(dockDrawsPeopleCount('/finance/payments', {}, 'admin')).toBe(false)
    expect(dockDrawsPeopleCount('/people/staff', {}, 'principal')).toBe(false)
  })

  it('leaves it out where the dock is hidden or People is not theirs', () => {
    expect(dockDrawsPeopleCount('/home', {}, 'admin', { hideTabBar: true })).toBe(false)
    expect(dockDrawsPeopleCount('/home', {}, 'admin', { allowed: new Set(['today']) })).toBe(false)
    expect(dockDrawsPeopleCount('/home', {}, 'teacher')).toBe(false)
  })
})
