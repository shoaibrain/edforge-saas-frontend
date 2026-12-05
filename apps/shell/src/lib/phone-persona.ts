/**
 * Phone personas and their tabs (#717 spec §10.2–§10.3). Pure, so the RBAC and
 * routing rules are unit-tested.
 *
 * A phone shows each staff role its own 3–4 daily places and no Settings tab:
 * Settings lives in the account sheet behind the dock's Account tab. Students and parents
 * keep their portal tabs (out of scope for this programme). Desktop and tablet
 * keep the full sidebar.
 */
import type { LucideIcon } from 'lucide-react'
import { CircleDollarSign, GraduationCap, Home, Presentation, ReceiptText, UsersRound, Wallet } from 'lucide-react'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import type { NavItem, NavItemGroup } from '../config/sidebar-modules'

export type PhonePersona = 'teacher' | 'principal' | 'admin' | 'accountant'

/** The persona whose Today home and tabs a phone shows; null for students, parents and no school. */
export function phonePersona(user: Pick<UserIdentity, 'globalRole' | 'assignments'> | null, schoolId: string | null): PhonePersona | null {
  if (!user) return null
  if (user.globalRole === 'TenantAdmin') return 'admin'
  const role: SchoolRole | undefined = schoolId ? user.assignments[schoolId] : undefined
  switch (role) {
    case 'Principal':
    case 'VicePrincipal':
    case 'Staff':
      return 'principal'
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

interface PersonaTab {
  id: string
  /** i18n key under `nav:phoneTabs`. */
  labelKey: string
  href: string
  icon: LucideIcon
  permission?: NavItem['permission']
}

const TODAY: PersonaTab = { id: 'home', labelKey: 'today', href: '/home', icon: Home }

const SCHOOL_LEAD: PersonaTab[] = [
  TODAY,
  { id: 'academics', labelKey: 'academics', href: '/academics', icon: GraduationCap, permission: { action: 'view', resource: 'students' } },
  { id: 'people', labelKey: 'people', href: '/people', icon: UsersRound, permission: { action: 'view', resource: 'staff' } },
  { id: 'finance', labelKey: 'finance', href: '/finance', icon: Wallet, permission: { action: 'view', resource: 'billing' } },
]

const TABS: Record<PhonePersona, PersonaTab[]> = {
  teacher: [
    TODAY,
    { id: 'classes', labelKey: 'classes', href: '/academics/classrooms', icon: Presentation, permission: { action: 'view', resource: 'students' } },
    { id: 'students', labelKey: 'students', href: '/academics/students', icon: GraduationCap, permission: { action: 'view', resource: 'students' } },
  ],
  principal: SCHOOL_LEAD,
  // The Schools hub opens from the account sheet's school row (#752 UI-24).
  admin: SCHOOL_LEAD,
  accountant: [
    TODAY,
    { id: 'payments', labelKey: 'payments', href: '/finance/payments', icon: ReceiptText, permission: { action: 'view', resource: 'billing' } },
    { id: 'accounts', labelKey: 'accounts', href: '/finance/accounts', icon: CircleDollarSign, permission: { action: 'view', resource: 'billing' } },
  ],
}

/**
 * The persona's tabs as one nav group, so they pass the sidebar's own ABAC
 * filter (useSecureNavGroups). `label` is the `nav:phoneTabs` key.
 */
export function personaTabGroup(persona: PhonePersona): NavItemGroup {
  return {
    id: `phone-${persona}`,
    items: TABS[persona].map((tab) => ({ id: tab.id, label: tab.labelKey, href: tab.href, icon: tab.icon, permission: tab.permission })),
  }
}

/**
 * Where an upright phone sends a persona instead of a place it has no tab for
 * (#765); null keeps the route. An accountant's Today is their Finance
 * overview: it has the student search, today's takings and Needs you, and
 * Payments and Accounts are their tabs. So `/finance` itself opens Today, where
 * the dock lights a tab, rather than a second overview no tab owns. Every
 * other Finance route (invoices, a record, setup) stays where it is.
 */
export function uprightPhoneRedirect(pathname: string, persona: PhonePersona | null): string | null {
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
  // Marking staff attendance (#756 D6); the day list without it is a People place.
  if (path === '/people/attendance' && search.mode === 'mark') return true
  // Creating a record is one task from start to save.
  if (/\/(new|create)$/.test(path) || /\/edit$/.test(path)) return true
  return false
}
