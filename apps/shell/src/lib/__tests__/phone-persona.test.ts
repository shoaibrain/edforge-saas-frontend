import { describe, expect, it } from 'vitest'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { isTaskScreen, personaTabGroup, phonePersona, type PhonePersona } from '../phone-persona'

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
    ['VicePrincipal', 'principal'],
    ['Staff', 'principal'],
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
  const tabs = (persona: PhonePersona, schools = 1) => personaTabGroup(persona, schools).items.map((item) => item.href)

  it('gives each role 3–4 tabs, Today first, and never a Settings tab', () => {
    expect(tabs('teacher')).toEqual(['/home', '/academics/classrooms', '/academics/students'])
    expect(tabs('principal')).toEqual(['/home', '/academics', '/people', '/finance'])
    expect(tabs('admin', 5)).toEqual(['/home', '/schools', '/people', '/finance'])
    expect(tabs('accountant')).toEqual(['/home', '/finance/payments', '/finance/accounts'])
    for (const persona of ['teacher', 'principal', 'admin', 'accountant'] as const) {
      expect(tabs(persona)).not.toContain('/settings')
      expect(tabs(persona, 5)).not.toContain('/settings')
    }
  })

  it('an admin with two or more schools gets the Schools hub; no admin tab opens Settings', () => {
    expect(tabs('admin', 2)).toContain('/schools')
    for (const count of [0, 1, 2, 16]) {
      expect(tabs('admin', count).some((href) => href.startsWith('/settings'))).toBe(false)
    }
  })

  it('an admin with one school gets the principal’s tabs: nothing to choose between', () => {
    expect(tabs('admin', 1)).toEqual(tabs('principal'))
    expect(tabs('admin', 0)).toEqual(tabs('principal'))
  })

  it('the school count changes only the admin’s tabs', () => {
    for (const persona of ['teacher', 'principal', 'accountant'] as const) {
      expect(tabs(persona, 1)).toEqual(tabs(persona, 7))
    }
  })

  it('gates module tabs with the sidebar permissions', () => {
    const finance = personaTabGroup('principal', 1).items.find((item) => item.id === 'finance')
    expect(finance?.permission).toEqual({ action: 'view', resource: 'billing' })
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
    ['/people/attendance', {}, true],
    ['/academics/students/new', {}, true],
    ['/academics/classrooms/create', {}, true],
    ['/academics/classrooms/sec-1/edit', {}, true],
    ['/home', {}, false],
    ['/finance/payments', {}, false],
  ] as const)('%s %j → %s', (path, search, expected) => {
    expect(isTaskScreen(path, search)).toBe(expected)
  })
})
