import { describe, expect, it } from 'vitest'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { isTaskScreen, personaTabGroup, phonePersona, phoneRedirect, type PhonePersona } from '../phone-persona'
import { LEVEL_1 } from '../persona-places'

const at = (role: SchoolRole | undefined, globalRole: UserIdentity['globalRole'] = 'StandardUser') => ({
  globalRole,
  assignments: role ? { 'school-1': role } : {},
})

describe('phonePersona', () => {
  it.each([
    ['Teacher', 'teacher'],
    ['Counselor', 'teacher'],
    ['Nurse', 'teacher'],
    ['Principal', 'principal'],
    ['VicePrincipal', 'vp'],
    ['Staff', 'staff'],
    ['Accountant', 'accountant'],
    ['Student', null],
    ['Parent', null],
  ] as const)('%s → %s', (role, persona) => {
    expect(phonePersona(at(role), 'school-1')).toBe(persona)
  })

  it('an organization admin is the admin persona at any school, even without a school role', () => {
    expect(phonePersona(at(undefined, 'TenantAdmin'), 'school-1')).toBe('admin')
    expect(phonePersona(at('Principal', 'TenantAdmin'), null)).toBe('admin')
  })

  it('no user or no school role: no persona', () => {
    expect(phonePersona(null, 'school-1')).toBeNull()
    expect(phonePersona(at('Teacher'), null)).toBeNull()
    expect(phonePersona(at('Teacher'), 'school-2')).toBeNull()
  })
})

describe('personaTabGroup', () => {
  const tabs = (persona: PhonePersona) => personaTabGroup(persona).items.map((item) => item.href)

  it('gives each role 3–4 tabs, Today first, and never a Settings tab', () => {
    expect(tabs('teacher')).toEqual(['/home', '/academics/classrooms', '/academics/students', '/calendar'])
    expect(tabs('principal')).toEqual(['/home', '/academics', '/people'])
    expect(tabs('accountant')).toEqual(['/home', '/finance/payments', '/finance/invoices', '/finance/accounts'])
    for (const persona of ['teacher', 'principal', 'admin', 'accountant'] as const) {
      expect(tabs(persona).some((href) => href.startsWith('/settings'))).toBe(false)
    }
  })

  it('an admin gets Today · Academics · People · Finance; the Schools hub opens from the account sheet', () => {
    expect(tabs('admin')).toEqual(['/home', '/academics', '/people', '/finance'])
    expect(tabs('admin')).not.toContain('/schools')
  })

  it('gates module tabs with the sidebar permissions', () => {
    const finance = personaTabGroup('admin').items.find((item) => item.id === 'finance')
    expect(finance?.permission).toEqual({ action: 'view', resource: 'billing' })
  })

  it('are the dock places of lib/persona-places, one stable group per persona', () => {
    expect(personaTabGroup('accountant')).toBe(personaTabGroup('accountant'))
    for (const persona of ['teacher', 'principal', 'admin', 'accountant'] as const) {
      expect(personaTabGroup(persona).items.map((item) => item.id)).toEqual(LEVEL_1[persona].map((place) => place.id))
    }
  })
})

describe('phoneRedirect', () => {
  it("sends an accountant from the Finance overview to Today, their overview", () => {
    expect(phoneRedirect('/finance', 'accountant')).toBe('/home')
    expect(phoneRedirect('/finance/', 'accountant')).toBe('/home')
  })

  it('keeps every other Finance route, and every route for the other personas', () => {
    for (const path of ['/finance/payments', '/finance/accounts', '/finance/invoices', '/finance/accounts/stu-1', '/finance/configuration', '/home']) {
      expect(phoneRedirect(path, 'accountant')).toBeNull()
    }
    for (const persona of ['admin', 'principal', 'teacher', null] as const) {
      expect(phoneRedirect('/finance', persona)).toBeNull()
    }
  })
})

describe('isTaskScreen', () => {
  it.each([
    ['/academics/classrooms/sec-1', { mode: 'attendance' }, true],
    ['/academics/classrooms/sec-1', { mode: 'marks' }, true],
    ['/academics/classrooms/sec-1', {}, false],
    ['/academics/classrooms', { mode: 'attendance' }, false],
    ['/academics/exams/ex-1', { tab: 'marks' }, true],
    ['/academics/exams/ex-1', { tab: 'overview' }, false],
    ['/finance/payments/record', {}, true],
    ['/finance/payments/record/', {}, true],
    ['/finance/invoices/generate', {}, true],
    ['/people/attendance', { mode: 'mark' }, true],
    ['/people/attendance', { mode: 'mark', date: '2026-12-01' }, true],
    ['/people/attendance', {}, false],
    ['/people/attendance', { date: '2026-12-01' }, false],
    ['/academics/students/new', {}, true],
    ['/academics/classrooms/create', {}, true],
    ['/academics/classrooms/sec-1/edit', {}, true],
    ['/academics/classrooms/sec-1/attendance', {}, true],
    ['/academics/classrooms/sec-1/attendance/', {}, true],
    ['/academics/classrooms/sec-1/attendance', { saved: 1 }, false],
    ['/academics/classrooms/sec-1/attendance/history', {}, false],
    ['/dev/attendance', { kind: 'everyday' }, true],
    ['/dev/attendance', { kind: 'everyday', saved: 1 }, false],
    ['/dev/attendance', { kind: 'safety' }, false],
    ['/home', {}, false],
    ['/finance/payments', {}, false],
  ] as const)('%s %j → %s', (path, search, expected) => {
    expect(isTaskScreen(path, search)).toBe(expected)
  })
})
