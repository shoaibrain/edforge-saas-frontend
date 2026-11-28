/** The roles page's words: each resource read as Can change / Can view / Can't do, and a role's one-line summary. */
import { describe, it, expect } from 'vitest'
import { accessLevel, roleAccess, summarizeRole } from '../role-matrix'

const CATALOG = [
  { resource: 'students', actions: ['view', 'create', 'edit', 'delete'], description: 'Students', category: 'student-management' },
  { resource: 'grades', actions: ['view', 'edit', 'approve'], description: 'Grades', category: 'academic' },
  { resource: 'attendance', actions: ['view', 'edit'], description: 'Attendance', category: 'academic' },
  { resource: 'iemis', actions: ['import', 'export'], description: 'Reporting', category: 'administration' },
]

describe('accessLevel', () => {
  it('reads any action beyond view as change, view alone as view, and nothing as none', () => {
    expect(accessLevel(['view', 'edit'])).toBe('change')
    expect(accessLevel(['export'])).toBe('change')
    expect(accessLevel(['view'])).toBe('view')
    expect(accessLevel([])).toBe('none')
  })
})

describe('roleAccess', () => {
  it('groups the catalog by area and says what the role holds of each resource', () => {
    const areas = roleAccess(CATALOG, ['students:view', 'grades:view,edit', 'iemis:export'])
    expect(areas.map((a) => [a.category, a.level])).toEqual([
      ['student-management', 'view'],
      ['academic', 'change'],
      ['administration', 'change'],
    ])
    const grades = areas[1].resources[0]
    expect(grades).toMatchObject({ resource: 'grades', level: 'change', granted: ['view', 'edit'], denied: ['approve'] })
    expect(areas[1].resources[1]).toMatchObject({ resource: 'attendance', level: 'none', granted: [], denied: ['view', 'edit'] })
    // A resource with no view action is still "change" when it grants one of its own.
    expect(areas[2].resources[0]).toMatchObject({ level: 'change', granted: ['export'], denied: ['import'] })
  })

  it('reads wildcard patterns through the ABAC matcher', () => {
    const [students] = roleAccess(CATALOG, ['students:*'])
    expect(students.resources[0].denied).toEqual([])
  })
})

describe('summarizeRole', () => {
  it('says "everything" only when every action on every resource is granted', () => {
    expect(summarizeRole(roleAccess(CATALOG, ['*:*']))).toEqual({ kind: 'everything' })
    expect(summarizeRole(roleAccess(CATALOG, ['students:*', 'grades:*', 'attendance:*', 'iemis:export']))).toEqual({ kind: 'everyArea' })
  })

  it('names the areas it can change and the ones it can only see', () => {
    expect(summarizeRole(roleAccess(CATALOG, ['students:view', 'grades:edit']))).toEqual({
      kind: 'some',
      change: ['academic'],
      view: ['student-management'],
    })
  })

  it('says nothing is granted when nothing is', () => {
    expect(summarizeRole(roleAccess(CATALOG, []))).toEqual({ kind: 'nothing' })
    expect(summarizeRole([])).toEqual({ kind: 'nothing' })
  })
})
