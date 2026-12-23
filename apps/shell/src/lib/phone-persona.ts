/**
 * Phone personas and their tabs (#717 spec §10.2–§10.3). Pure, so the RBAC and
 * routing rules are unit-tested.
 *
 * A phone shows each staff role its own 3–4 daily places and no Settings tab:
 * Settings lives in the account sheet behind the dock's Account tab. Students and parents
 * keep their portal tabs (out of scope for this programme). Desktop and tablet
 * keep the full sidebar.
 */
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type { NavItemGroup } from '../config/sidebar-modules'
import { LEVEL_1 } from './persona-places'

export type PhonePersona = 'teacher' | 'principal' | 'admin' | 'accountant' | 'vp' | 'staff'
/** Students and parents: their own places in the same dock (ds ROOT.parent). */
export type PortalPersona = 'parent' | 'student'

/** The portal persona for a student's or a parent's role at the school; null for staff and no school. */
export function portalPersona(user: Pick<UserIdentity, 'globalRole' | 'assignments'> | null, schoolId: string | null): PortalPersona | null {
  if (!user || user.globalRole === 'TenantAdmin' || !schoolId) return null
  const role = user.assignments[schoolId]
  return role === 'Parent' ? 'parent' : role === 'Student' ? 'student' : null
}

export type BasePersona = 'teacher' | 'principal' | 'admin' | 'accountant'

/** Until the vice principal and support staff have their own Today pages, they read the principal's. */
export function basePersona(persona: PhonePersona): BasePersona {
  return persona === 'vp' || persona === 'staff' ? 'principal' : persona
}

/** The persona whose Today home and tabs a phone shows; null for students, parents and no school. */
export function phonePersona(user: Pick<UserIdentity, 'globalRole' | 'assignments'> | null, schoolId: string | null): PhonePersona | null {
  if (!user) return null
  if (user.globalRole === 'TenantAdmin') return 'admin'
  const role: SchoolRole | undefined = schoolId ? user.assignments[schoolId] : undefined
  switch (role) {
    case 'Principal':
      return 'principal'
    case 'VicePrincipal':
      return 'vp'
    case 'Staff':
      return 'staff'
    case 'Accountant':
      return 'accountant'
    case 'Teacher':
    case 'Counselor':
    case 'Nurse':
      return 'teacher'
    default:
      return null
  }
}

const TAB_GROUPS = new Map<PhonePersona, NavItemGroup>()

/**
 * The persona's Level 1 places (lib/persona-places, the dock's and the
 * sidebar's own) as one nav group, so they pass the sidebar's ABAC filter
 * (useSecureNavGroups). `label` is the `nav:phoneTabs` key. One stable group
 * per persona, since the filter memoizes on it. The Schools hub opens from
 * the account sheet's school row (#752 UI-24), not a tab.
 */
export function personaTabGroup(persona: PhonePersona): NavItemGroup {
  let group = TAB_GROUPS.get(persona)
  if (!group) {
    group = {
      id: `phone-${persona}`,
      items: LEVEL_1[persona].map((place) => ({ id: place.id, label: place.labelKey, href: place.href, icon: place.icon, permission: place.permission })),
    }
    TAB_GROUPS.set(persona, group)
  }
  return group
}

/**
 * Where a phone sends a persona instead of a place it has no tab for
 * (#765); null keeps the route. An accountant's Today is their Finance
 * overview: it has the student search, today's takings and Needs you, and
 * Payments and Accounts are their tabs. So `/finance` itself opens Today, where
 * the dock lights a tab, rather than a second overview no tab owns. Every
 * other Finance route (invoices, a record, setup) stays where it is.
 */
export function phoneRedirect(pathname: string, persona: PhonePersona | null): string | null {
  const path = pathname.replace(/\/+$/, '')
  return persona === 'accountant' && path === '/finance' ? '/home' : null
}

/**
 * Task screens hide the tab bar (spec §10.3): the person is mid-task, the
 * screen brings its own way back and a bottom bar for the one action. Routes
 * are the module screens that are a single task today.
 */
export function isTaskScreen(pathname: string, search: Record<string, unknown>): boolean {
  const path = pathname.replace(/\/+$/, '')
  // A classroom step: take attendance, enter marks, finalize, add students, roll numbers…
  if (/^\/academics\/classrooms\/[^/]+$/.test(path) && typeof search.mode === 'string' && search.mode !== '') return true
  // Exam mark entry.
  if (/^\/academics\/exams\/[^/]+$/.test(path) && search.tab === 'marks') return true
  // Take a payment.
  if (path === '/finance/payments/record') return true
  // Billing students: its own pinned bar holds Save and Issue.
  if (path === '/finance/invoices/generate') return true
  // Marking staff attendance (#756 D6); the day list without it is a People place.
  if (path === '/people/attendance' && search.mode === 'mark') return true
  // Creating a record is one task from start to save.
  if (/\/(new|create)$/.test(path) || /\/edit$/.test(path)) return true
  // Take attendance for one class, until it is saved (?saved=1 is the pushed saved page).
  if (/^\/academics\/classrooms\/[^/]+\/attendance$/.test(path) && search.saved === undefined) return true
  // The attendance kit's development page (FS-16): the class roll until it is saved.
  if (path === '/dev/attendance' && search.kind !== 'safety' && search.saved === undefined) return true
  return false
}
