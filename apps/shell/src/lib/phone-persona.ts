/**
 * Phone personas and their tabs (#717 spec §10.2–§10.3). Pure, so the RBAC and
 * routing rules are unit-tested.
 *
 * A phone shows each staff role its own 3–4 daily places and no Settings tab:
 * Settings lives in the account sheet behind the avatar. Students and parents
 * keep their portal tabs (out of scope for this programme). Desktop and tablet
 * keep the full sidebar.
 */
import type { LucideIcon } from 'lucide-react'
import { Building2, CircleDollarSign, GraduationCap, Home, Presentation, ReceiptText, UsersRound, Wallet } from 'lucide-react'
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

const TABS: Record<PhonePersona, PersonaTab[]> = {
  teacher: [
    TODAY,
    { id: 'classes', labelKey: 'classes', href: '/academics/classrooms', icon: Presentation, permission: { action: 'view', resource: 'students' } },
    { id: 'students', labelKey: 'students', href: '/academics/students', icon: GraduationCap, permission: { action: 'view', resource: 'students' } },
  ],
  principal: [
    TODAY,
    { id: 'academics', labelKey: 'academics', href: '/academics', icon: GraduationCap, permission: { action: 'view', resource: 'students' } },
    { id: 'people', labelKey: 'people', href: '/people', icon: UsersRound, permission: { action: 'view', resource: 'staff' } },
    { id: 'finance', labelKey: 'finance', href: '/finance', icon: Wallet, permission: { action: 'view', resource: 'billing' } },
  ],
  admin: [
    TODAY,
    { id: 'schools', labelKey: 'schools', href: '/schools', icon: Building2 },
    { id: 'people', labelKey: 'people', href: '/people', icon: UsersRound, permission: { action: 'view', resource: 'staff' } },
    { id: 'finance', labelKey: 'finance', href: '/finance', icon: Wallet, permission: { action: 'view', resource: 'billing' } },
  ],
  accountant: [
    TODAY,
    { id: 'payments', labelKey: 'payments', href: '/finance/payments', icon: ReceiptText, permission: { action: 'view', resource: 'billing' } },
    { id: 'accounts', labelKey: 'accounts', href: '/finance/accounts', icon: CircleDollarSign, permission: { action: 'view', resource: 'billing' } },
  ],
}

/**
 * The persona's tabs as one nav group, so they pass the sidebar's own ABAC
 * filter (useSecureNavGroups). `label` is the `nav:phoneTabs` key. An admin
 * with one school has nothing to choose between, so gets the principal's
 * tabs; the Schools hub needs two or more (#717 §11.7).
 */
export function personaTabGroup(persona: PhonePersona, schoolCount: number): NavItemGroup {
  const tabs = persona === 'admin' && schoolCount < 2 ? TABS.principal : TABS[persona]
  return {
    id: `phone-${persona}`,
    items: tabs.map((tab) => ({ id: tab.id, label: tab.labelKey, href: tab.href, icon: tab.icon, permission: tab.permission })),
  }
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
  // Take a payment, and staff attendance for the day.
  if (path === '/finance/payments/record' || path === '/people/attendance') return true
  // Creating a record is one task from start to save.
  if (/\/(new|create)$/.test(path) || /\/edit$/.test(path)) return true
  return false
}
