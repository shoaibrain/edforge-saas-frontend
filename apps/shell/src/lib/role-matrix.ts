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
