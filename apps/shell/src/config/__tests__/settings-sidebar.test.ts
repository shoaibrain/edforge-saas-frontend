import { describe, expect, it } from 'vitest'
import { SIDEBAR_MODULES } from '../sidebar-modules'
import { PERSONAS, SCHOOLS } from '@/test/personas'

const groups = SIDEBAR_MODULES.settings.groups
const group = (id: string) => groups.find((g) => g.id === id)!
const rows = groups.flatMap((g) => g.items).filter((i) => i.id !== 'auth-debug')

describe('Settings IA (#711 HIG Settings)', () => {
  it('is You, This school, Organization, then one Activity log row — eleven rows, and a twelfth behind its switch', () => {
    expect(groups.map((g) => g.id)).toEqual(['you', 'this-school', 'organization', 'activity'])
    expect(group('you').items.map((i) => i.href)).toEqual(['/settings/account', '/settings/preferences', '/settings/security'])
    // School setup is here for the new frame, whose Academics places don't carry it.
    expect(group('this-school').items.map((i) => i.href)).toEqual(['/settings/school', '/settings/school/who-can', '/settings?view=student-photos', '/settings?view=transport-rules', '/academics/setup'])
    expect(group('organization').items.filter((i) => i.id !== 'auth-debug').map((i) => i.href)).toEqual(['/settings/workspace', '/settings/organization', '/settings/organization/access'])
    expect(group('activity').items.map((i) => i.href)).toEqual(['/settings/audit'])
    expect(rows.filter((i) => !i.requiresFeature)).toHaveLength(11)
    expect(rows).toHaveLength(12)
  })

  it('lists every page once — no overview, no module pages, no duplicate Activity', () => {
    const hrefs = rows.map((i) => i.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
    expect(new Set(rows.map((i) => i.id)).size).toBe(rows.length)
    for (const gone of ['/settings', '/settings/access', '/settings/roles', '/settings/school/grades', '/settings/school/rooms', '/settings/school/year']) {
      expect(hrefs).not.toContain(gone)
    }
  })

  it('offers a person their own pages whatever their rights', () => {
    for (const item of group('you').items) {
      expect(item.permission).toBeUndefined()
      expect(item.tenantRoles).toBeUndefined()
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

  it('the school setup hub lives in Academics › Setup, on the header school (SET-B1)', () => {
    expect(setup.items.map((i) => i.href)).toEqual(['/academics/setup'])
    expect(setup.items[0]).toMatchObject({ permission: { action: 'edit', resource: 'scheduling' }, requiresActiveSchool: true })
  })

  it('Users & access and Roles live in Settings › Organization, for organization admins; People has no Access group (S2-14)', () => {
    const org = SIDEBAR_MODULES.settings.groups.find((g) => g.id === 'organization')!
    const moved = org.items.filter((i) => i.id === 'users-access')
    expect(moved.map((i) => i.href)).toEqual(['/settings/organization/access'])
    for (const item of moved) expect(item.tenantRoles).toEqual(['TenantAdmin'])
    expect(org.items.some((i) => i.id === 'rbac-security')).toBe(false)
    expect(SIDEBAR_MODULES.people.groups.find((g) => g.id === 'access')).toBeUndefined()
  })
})
