import { describe, expect, it } from 'vitest'
import { SIDEBAR_MODULES } from '../sidebar-modules'
import { PERSONAS, SCHOOLS } from '@/test/personas'

const groups = SIDEBAR_MODULES.settings.groups
const group = (id: string) => groups.find((g) => g.id === id)!
const rows = groups.flatMap((g) => g.items).filter((i) => i.id !== 'auth-debug')

describe('Settings IA (#711 HIG Settings)', () => {
  it('is You, This school, Organization, then one Activity log row — nine rows', () => {
    expect(groups.map((g) => g.id)).toEqual(['you', 'this-school', 'organization', 'activity'])
    expect(group('you').items.map((i) => i.href)).toEqual(['/settings/account', '/settings/preferences', '/settings/security'])
    expect(group('this-school').items.map((i) => i.href)).toEqual(['/settings/school', '/settings/school/attendance', '/settings/branding'])
    expect(group('organization').items.filter((i) => i.id !== 'auth-debug').map((i) => i.href)).toEqual(['/settings/workspace', '/settings/organization'])
    expect(group('activity').items.map((i) => i.href)).toEqual(['/settings/audit'])
    expect(rows).toHaveLength(9)
  })

  it('leaves the school year to Academics › Setup, so opening it never switches the module (Y-5)', () => {
    expect(rows.map((i) => i.href)).not.toContain('/settings/school/year')
    const setup = SIDEBAR_MODULES.academics.groups.find((g) => g.id === 'setup')!
    expect(setup.items.map((i) => i.href)).toContain('/academics/setup/year')
  })

  it('lists every page once — no overview, no module pages, no duplicate Activity', () => {
    const hrefs = rows.map((i) => i.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
    expect(new Set(rows.map((i) => i.id)).size).toBe(rows.length)
    for (const gone of ['/settings', '/settings/access', '/settings/roles', '/settings/school/grades', '/settings/school/rooms']) {
      expect(hrefs).not.toContain(gone)
    }
  })

  it('shows the Organization group to organization admins only', () => {
    for (const item of group('organization').items) expect(item.tenantRoles).toEqual(['TenantAdmin'])
  })

  it('scopes the one Activity log row by role: every school for admins, the header school for a principal', () => {
    const activity = group('activity').items[0]
    expect(activity.visibleTo?.(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)).toBe(true)
    expect(activity.visibleTo?.(PERSONAS.principal, SCHOOLS.scoggins.id)).toBe(true)
    expect(activity.visibleTo?.(PERSONAS.principal, SCHOOLS.goldenGate.id)).toBe(false)
    expect(activity.visibleTo?.(PERSONAS.principal, null)).toBe(false)
    expect(activity.visibleTo?.(PERSONAS.teacherAndParent, SCHOOLS.scoggins.id)).toBe(false)
  })

  it('keeps every school page on the header school, with no tabs', () => {
    for (const item of group('this-school').items) {
      expect(item.requiresActiveSchool).toBe(true)
      expect(item.href).not.toContain('?tab=')
    }
  })
})

describe('Relocations (#711 PR-5)', () => {
  const setup = SIDEBAR_MODULES.academics.groups.find((g) => g.id === 'setup')!
  const access = SIDEBAR_MODULES.people.groups.find((g) => g.id === 'access')!

  it('Grades and Rooms live in Academics › Setup, on the header school', () => {
    expect(setup.items.map((i) => i.href)).toEqual(['/academics/setup/year', '/academics/setup/periods', '/academics/setup/grades', '/academics/setup/rooms'])
    for (const item of setup.items.filter((i) => i.id !== 'academics-year' && i.id !== 'academics-periods')) {
      expect(item.permission).toEqual({ action: 'view', resource: 'settings:school' })
      expect(item.requiresActiveSchool).toBe(true)
    }
  })

  it('Users & access and Roles live in People › Access, for organization admins', () => {
    expect(access.items.map((i) => i.href)).toEqual(['/people/access', '/people/roles'])
    for (const item of access.items) expect(item.tenantRoles).toEqual(['TenantAdmin'])
  })
})
