/**
 * The school roles from the server: each role's default permission patterns
 * (`GET /roles/defaults`) read against the permission catalog, in words.
 */

import { patternGrants } from '@edforge/abac'
import type { PermissionDefinition } from '@/services/users.service'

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


export const humanize = (key: string): string => {
  const words = key.replace(/[-_:]/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// ============================================================================
// ROLES PAGE (/settings/organization/roles): one card per school role, in words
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
 * What a role may do with one resource, in three words: `change` when any
 * action beyond view is granted (create, edit, delete, manage, configure,
 * approve, send, import, export…), `view` when only view is, `none` otherwise.
 */
export type AccessLevel = 'change' | 'view' | 'none'

export interface ResourceAccess {
  resource: string
  description: string
  level: AccessLevel
  /** The resource's actions this role holds, in catalog order. */
  granted: string[]
  /** The resource's actions this role doesn't hold, in catalog order. */
  denied: string[]
}

export interface AreaAccess {
  category: string
  /** The most the role can do with anything in the area. */
  level: AccessLevel
  resources: ResourceAccess[]
}

export function accessLevel(granted: readonly string[]): AccessLevel {
  if (granted.some((a) => a !== 'view')) return 'change'
  return granted.includes('view') ? 'view' : 'none'
}

/** One role's defaults read against the catalog, grouped by area in the server's order. */
export function roleAccess(catalog: readonly PermissionDefinition[], patterns: readonly string[]): AreaAccess[] {
  return byCategory(catalog).map(({ category, resources }) => {
    const rows = resources.map((p): ResourceAccess => {
      const granted = p.actions.filter((action) => grants(patterns, p.resource, action))
      const denied = p.actions.filter((action) => !granted.includes(action))
      return { resource: p.resource, description: p.description, level: accessLevel(granted), granted, denied }
    })
    const level: AccessLevel = rows.some((r) => r.level === 'change') ? 'change' : rows.some((r) => r.level === 'view') ? 'view' : 'none'
    return { category, level, resources: rows }
  })
}

/**
 * The one line on a role's card, worked out from its defaults:
 * - `everything`: every action on every resource;
 * - `everyArea`: sees every resource and changes something in every area;
 * - `nothing`: no action at all;
 * - `some`: the areas it can change something in, and the areas it can only see.
 */
export type RoleSummary =
  | { kind: 'everything' | 'everyArea' | 'nothing' }
  | { kind: 'some'; change: string[]; view: string[] }

export function summarizeRole(areas: readonly AreaAccess[]): RoleSummary {
  const resources = areas.flatMap((a) => a.resources)
  if (resources.length === 0 || resources.every((r) => r.granted.length === 0)) return { kind: 'nothing' }
  if (resources.every((r) => r.denied.length === 0)) return { kind: 'everything' }
  if (resources.every((r) => r.level !== 'none') && areas.every((a) => a.level === 'change')) return { kind: 'everyArea' }
  return {
    kind: 'some',
    change: areas.filter((a) => a.level === 'change').map((a) => a.category),
    view: areas.filter((a) => a.level === 'view').map((a) => a.category),
  }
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
