import { describe, expect, it } from 'vitest'
import { SIDEBAR_MODULES } from '../sidebar-modules'
import { PERSONAS, SCHOOLS } from '@/test/personas'

const groups = SIDEBAR_MODULES.settings.groups
const group = (id: string) => groups.find((g) => g.id === id)!

describe('Settings sidebar (D2)', () => {
  it('has Overview, then You, This school and Organization', () => {
    expect(groups.map((g) => g.id)).toEqual(['main', 'you', 'this-school', 'organization'])
    expect(group('you').items.map((i) => i.href)).toEqual(['/settings/account', '/settings/preferences', '/settings/security'])
    expect(group('this-school').items.map((i) => i.id)).toEqual(['school-overview', 'school-year', 'school-grades', 'school-rooms', 'school-attendance', 'branding', 'audit-trail'])
  })

  it('shows the Organization group to organization admins only (N2)', () => {
    for (const item of group('organization').items) expect(item.tenantRoles).toEqual(['TenantAdmin'])
  })

  it("puts a principal's people activity under This school, and an admin's under Organization", () => {
    const schoolActivity = group('this-school').items.find((i) => i.id === 'audit-trail')!
    expect(schoolActivity.visibleTo?.(PERSONAS.principal, SCHOOLS.scoggins.id)).toBe(true)
    expect(schoolActivity.visibleTo?.(PERSONAS.principalOfTwo, SCHOOLS.himalayan.id)).toBe(true)
    expect(schoolActivity.visibleTo?.(PERSONAS.orgAdmin, SCHOOLS.scoggins.id)).toBe(false)
    expect(schoolActivity.visibleTo?.(PERSONAS.teacherAndParent, SCHOOLS.scoggins.id)).toBe(false)
  })

  it('follows the header’s school: a principal elsewhere sees no This school › Activity', () => {
    const schoolActivity = group('this-school').items.find((i) => i.id === 'audit-trail')!
    expect(schoolActivity.visibleTo?.(PERSONAS.principal, SCHOOLS.goldenGate.id)).toBe(false)
    expect(schoolActivity.visibleTo?.(PERSONAS.principal, null)).toBe(false)
  })

  it('gives each school page its own row on the header’s school, with no tabs (SS14)', () => {
    const pages = group('this-school').items.filter((i) => i.id.startsWith('school-'))
    expect(pages.map((i) => i.href)).toEqual(['/settings/school', '/settings/school/year', '/settings/school/grades', '/settings/school/rooms', '/settings/school/attendance'])
    for (const item of pages) expect(item.requiresActiveSchool).toBe(true)
    for (const item of pages) expect(item.href).not.toContain('?tab=')
  })
})
