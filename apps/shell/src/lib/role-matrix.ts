/**
 * The roles matrix from the server: each school role's default permission
 * patterns (`GET /roles/defaults`) read against the permission catalog.
 */

import { patternGrants } from '@edforge/abac'
import type { PermissionDefinition } from '@/services/users.service'

/** The columns every resource is read against; any other action a resource has shows under "Other". */
export const MATRIX_ACTIONS = ['view', 'create', 'edit', 'delete', 'manage', 'export'] as const

/** Resources that only exist for one archetype. */
const ARCHETYPE_ONLY: Record<string, string> = { iemis: 'PABSON' }

export function catalogFor(permissions: readonly PermissionDefinition[], archetype: string | null | undefined): PermissionDefinition[] {
  return permissions.filter((p) => !ARCHETYPE_ONLY[p.resource] || ARCHETYPE_ONLY[p.resource] === archetype)
}

export function grants(patterns: readonly string[], resource: string, action: string): boolean {
  return patterns.some((pattern) => patternGrants(pattern, `${resource}:${action}`))
}

/** The catalog grouped by category, in the order the server lists them. */
export function byCategory(permissions: readonly PermissionDefinition[]): { category: string; resources: PermissionDefinition[] }[] {
  const groups = new Map<string, PermissionDefinition[]>()
  for (const p of permissions) groups.set(p.category, [...(groups.get(p.category) ?? []), p])
  return [...groups].map(([category, resources]) => ({ category, resources }))
}

/** Every action a role holds across the catalog, out of every action the catalog lists. */
export function coverage(patterns: readonly string[], permissions: readonly PermissionDefinition[]): { granted: number; total: number; pct: number } {
  let granted = 0
  let total = 0
  for (const p of permissions) {
    for (const action of p.actions) {
      total += 1
      if (grants(patterns, p.resource, action)) granted += 1
    }
  }
  return { granted, total, pct: total ? Math.round((granted / total) * 100) : 0 }
}

export const humanize = (key: string): string => {
  const words = key.replace(/[-_:]/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// ============================================================================
// ROLES PAGE (/settings/roles): one role read on its own, or against another
// ============================================================================

/** The order the school roles are offered in; a role the server adds goes last. */
export const ROLE_ORDER = ['Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Counselor', 'Nurse', 'Staff', 'Student', 'Parent'] as const

export function sortRoles<T extends { role: string }>(roles: readonly T[]): T[] {
  const rank = (role: string) => {
    const i = (ROLE_ORDER as readonly string[]).indexOf(role)
    return i === -1 ? ROLE_ORDER.length : i
  }
  return [...roles].sort((a, b) => rank(a.role) - rank(b.role))
}

/**
 * One cell. Alone: `yes` or `no`. Against another role: `yes` and `no` when
 * both agree, `plus` when only this role may, `minus` when only the other may.
 * `na` when the resource has no such action.
 */
export type Mark = 'yes' | 'no' | 'plus' | 'minus' | 'na'

export function markOf(mine: boolean, theirs: boolean): Mark {
  if (mine && theirs) return 'yes'
  if (mine) return 'plus'
  if (theirs) return 'minus'
  return 'no'
}

/** How much of an area a role holds, in words rather than a percentage. */
export type AreaSummary = 'none' | 'all' | 'viewOnly' | 'most' | 'some'

export interface MatrixRow {
  resource: string
  description: string
  /** One per `MATRIX_ACTIONS` column. */
  cells: Mark[]
  /** The resource's other actions, for the "Also" column. */
  extras: { action: string; mark: Mark }[]
  differs: boolean
}

export interface MatrixArea {
  category: string
  summary: AreaSummary
  rows: MatrixRow[]
}

export function areaSummary(patterns: readonly string[], resources: readonly PermissionDefinition[]): AreaSummary {
  let total = 0
  let granted = 0
  let beyondView = false
  for (const p of resources) {
    for (const action of p.actions) {
      total += 1
      if (grants(patterns, p.resource, action)) {
        granted += 1
        if (action !== 'view') beyondView = true
      }
    }
  }
  if (granted === 0) return 'none'
  if (granted === total) return 'all'
  if (!beyondView) return 'viewOnly'
  return granted / total >= 0.6 ? 'most' : 'some'
}

/**
 * The matrix for `patterns`, grouped by area. With `against`, each cell says
 * where the two roles differ, and `onlyDifferences` keeps the rows that do.
 * `differences` counts every cell and extra action that differs.
 */
export function buildMatrix(
  catalog: readonly PermissionDefinition[],
  patterns: readonly string[],
  against: readonly string[] | null = null,
  onlyDifferences = false,
): { areas: MatrixArea[]; differences: number } {
  const other = against ?? patterns
  let differences = 0
  const areas: MatrixArea[] = []
  for (const { category, resources } of byCategory(catalog)) {
    const rows: MatrixRow[] = []
    for (const p of resources) {
      const mark = (action: string) => markOf(grants(patterns, p.resource, action), grants(other, p.resource, action))
      const cells = MATRIX_ACTIONS.map((action) => (p.actions.includes(action) ? mark(action) : 'na'))
      const extras = p.actions.filter((a) => !(MATRIX_ACTIONS as readonly string[]).includes(a)).map((action) => ({ action, mark: mark(action) }))
      const changed = [...cells, ...extras.map((e) => e.mark)].filter((m) => m === 'plus' || m === 'minus').length
      differences += changed
      if (onlyDifferences && against && changed === 0) continue
      rows.push({ resource: p.resource, description: p.description, cells, extras, differs: changed > 0 })
    }
    if (rows.length > 0) areas.push({ category, summary: areaSummary(patterns, resources), rows })
  }
  return { areas, differences }
}

/**
 * How many people hold each school role at any school, from the unfiltered
 * `GET /users` pages. Count only a list read to its end (`accountCensus` is
 * `counted`); past the page cap the page shows "—" instead.
 */
export function holdersByRole(pages: readonly { items: readonly { userId: string; schoolRoles: readonly { roles: readonly string[] }[] }[] }[]): Map<string, number> {
  const holders = new Map<string, Set<string>>()
  for (const page of pages) {
    for (const user of page.items) {
      for (const s of user.schoolRoles) {
        for (const role of s.roles) {
          const set = holders.get(role) ?? new Set<string>()
          set.add(user.userId)
          holders.set(role, set)
        }
      }
    }
  }
  return new Map([...holders].map(([role, set]) => [role, set.size]))
}
