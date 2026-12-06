/**
 * The phone dock's model (#756 spec §4.2): a pure function of the route, the
 * module and the persona. It never reads history, scroll position or usage,
 * so the same place always shows the same dock.
 *
 * Level 1 (`root`): the persona's places and the account circle.
 * Level 2 (`module`): inside Academics, Finance or People, for the admin and
 * principal: the lead circle (to Today; hold it for the module switcher) and
 * the module's four places.
 * Pushed (`pushed`): a record or setup screen, and the accountant's Invoices:
 * the lead circle goes back, and the screen's own action (published by
 * MobilePageFrame) fills the rest.
 * Hidden: task screens (`isTaskScreen`), the open keyboard, or a screen that
 * asks.
 */
import type { LucideIcon } from 'lucide-react'
import { ClipboardCheck, CalendarX, Clock, Coins, FileText, GraduationCap, Home, LayoutGrid, Presentation, Receipt, UserCheck, UsersRound, Wallet } from 'lucide-react'
import type { NavItem, NavItemGroup } from '../config/sidebar-modules'
import { isTaskScreen, type PhonePersona } from './phone-persona'

export type DockModule = 'academics' | 'finance' | 'people'

/** The Needs you counts the shell already holds (§4.5, §11); absent means unknown. */
export interface DockCounts {
  /** Classrooms not marked today: the school's for a leader, the teacher's own for a teacher. */
  classesNotMarked?: number
  /** Exam results ready to publish. */
  examsToPublish?: number
  /** Staff on the school's list who can't sign in (no login, invited, login off). */
  staffCantSignIn?: number
  /** Student accounts with an invoice overdue more than 30 days (dashboard summary `overdueAccounts.over30`). */
  accountsOverdue30?: number
  /** Draft invoices not issued yet. */
  invoicesToIssue?: number
}

type CountKey = keyof DockCounts

interface PlaceDef {
  id: string
  /** i18n key under `nav:phoneTabs`. */
  labelKey: string
  href: string
  icon: LucideIcon
  permission?: NavItem['permission']
  requiresActiveSchool?: boolean
  requiresSchoolFeature?: NavItem['requiresSchoolFeature']
  /** A place counted on its own (the teacher's Classes, the accountant's Accounts). */
  count?: CountKey
  /** A Level 1 module place: its badge is the module's lead count (§4.5). */
  lead?: DockModule
}

export interface DockPlace {
  id: string
  labelKey: string
  href: string
  icon: LucideIcon
  /** The badge to draw: 0 draws none. Never set on the active place. */
  badge: number
}

export type DockModel =
  | { level: 'hidden' }
  | { level: 'root'; places: DockPlace[]; activeId: string | null }
  | { level: 'module'; module: DockModule; places: DockPlace[]; activeId: string | null; switcher: DockPlace[] }
  | { level: 'pushed'; parent: string }
  /** Students and parents: their portal tabs, outside this model (P10). */
  | { level: 'portal' }

export interface DockEnv {
  /** The soft keyboard is up, or a text field has focus. */
  keyboardOpen?: boolean
  /** The screen asked for no dock (MobilePageFrame `hideTabBar`). */
  hideTabBar?: boolean
  /** Place ids that passed the sidebar's ABAC filter; undefined allows every place. */
  allowed?: ReadonlySet<string>
}

const STUDENTS_VIEW = { action: 'view', resource: 'students' } as const
const BILLING_VIEW = { action: 'view', resource: 'billing' } as const
const STAFF_VIEW = { action: 'view', resource: 'staff' } as const

const TODAY: PlaceDef = { id: 'home', labelKey: 'today', href: '/home', icon: Home }

/** Level 1 of the admin and principal, and the module switcher's list. */
const SCHOOL_LEAD: PlaceDef[] = [
  TODAY,
  { id: 'academics', labelKey: 'academics', href: '/academics', icon: GraduationCap, permission: STUDENTS_VIEW, lead: 'academics' },
  { id: 'people', labelKey: 'people', href: '/people', icon: UsersRound, permission: STAFF_VIEW, lead: 'people' },
  { id: 'finance', labelKey: 'finance', href: '/finance', icon: Wallet, permission: BILLING_VIEW, lead: 'finance' },
]

const LEVEL_1: Record<PhonePersona, PlaceDef[]> = {
  admin: SCHOOL_LEAD,
  principal: SCHOOL_LEAD,
  teacher: [
    TODAY,
    { id: 'classes', labelKey: 'classes', href: '/academics/classrooms', icon: Presentation, permission: STUDENTS_VIEW, count: 'classesNotMarked' },
    { id: 'students', labelKey: 'students', href: '/academics/students', icon: GraduationCap, permission: STUDENTS_VIEW },
  ],
  accountant: [
    TODAY,
    { id: 'payments', labelKey: 'payments', href: '/finance/payments', icon: Receipt, permission: BILLING_VIEW },
    { id: 'accounts', labelKey: 'accounts', href: '/finance/accounts', icon: Coins, permission: BILLING_VIEW, count: 'accountsOverdue30' },
  ],
}

/** Each module's four places (D3: Curriculum is an Overview tile), gated like the sidebar's items. */
const MODULE_PLACES: Record<DockModule, PlaceDef[]> = {
  academics: [
    { id: 'academics:overview', labelKey: 'overview', href: '/academics', icon: LayoutGrid, permission: STUDENTS_VIEW },
    { id: 'academics:students', labelKey: 'students', href: '/academics/students', icon: GraduationCap, permission: STUDENTS_VIEW, requiresActiveSchool: true },
    { id: 'academics:classes', labelKey: 'classes', href: '/academics/classrooms', icon: Presentation, permission: { action: 'view', resource: 'classes' }, requiresActiveSchool: true },
    { id: 'academics:exams', labelKey: 'exams', href: '/academics/exams', icon: ClipboardCheck, permission: { action: 'view', resource: 'assessments' }, requiresActiveSchool: true },
  ],
  finance: [
    { id: 'finance:overview', labelKey: 'overview', href: '/finance', icon: LayoutGrid, permission: BILLING_VIEW },
    { id: 'finance:payments', labelKey: 'payments', href: '/finance/payments', icon: Receipt, permission: BILLING_VIEW, requiresActiveSchool: true },
    { id: 'finance:invoices', labelKey: 'invoices', href: '/finance/invoices', icon: FileText, permission: BILLING_VIEW, requiresActiveSchool: true },
    { id: 'finance:accounts', labelKey: 'accounts', href: '/finance/accounts', icon: Coins, permission: BILLING_VIEW, requiresActiveSchool: true },
  ],
  people: [
    { id: 'people:overview', labelKey: 'overview', href: '/people', icon: LayoutGrid, permission: STAFF_VIEW },
    { id: 'people:staff', labelKey: 'staff', href: '/people/staff', icon: UserCheck, permission: STAFF_VIEW, requiresActiveSchool: true },
    { id: 'people:leave', labelKey: 'leave', href: '/people/leave', icon: CalendarX, permission: STAFF_VIEW, requiresActiveSchool: true },
    { id: 'people:attendance', labelKey: 'attendance', href: '/people/attendance', icon: Clock, permission: STAFF_VIEW, requiresActiveSchool: true, requiresSchoolFeature: 'staffAttendance' },
  ],
}

const MODULES = Object.keys(MODULE_PLACES) as DockModule[]

/**
 * Each module's Needs you counts in their Needs you order, with the place each
 * belongs to on Level 2. The module's badge is its lead item (§4.5): the
 * first that needs someone. Level 1 shows it on the module, and Level 2 on
 * that place only, so the two levels always show the same figure. An item
 * the shell can't know yet stops the search: the lead is then unknown, and
 * the module shows no badge rather than the next item's.
 */
const MODULE_NEEDS: Record<DockModule, ReadonlyArray<readonly [CountKey, string]>> = {
  academics: [['classesNotMarked', 'academics:classes'], ['examsToPublish', 'academics:exams']],
  // Accounts overdue more than 30 days: the dashboard summary's `overdueAccounts` (shoaibrain/edforge#1610);
  // unknown from an older server, and Finance then shows none.
  finance: [['accountsOverdue30', 'finance:accounts'], ['invoicesToIssue', 'finance:invoices']],
  people: [['staffCantSignIn', 'people:staff']],
}

/** The module's lead Needs you count and the Level 2 place it belongs to; null when none is known to need anyone. */
export function moduleLead(module: DockModule, counts: DockCounts, env: DockEnv = {}): { count: number; placeId: string } | null {
  for (const [key, placeId] of MODULE_NEEDS[module]) {
    if (env.allowed && !env.allowed.has(placeId)) continue
    const count = counts[key]
    if (count === undefined) return null
    if (count > 0) return { count, placeId }
  }
  return null
}

/** The module switcher's crayon per place (spec §4.2, board D6). */
export const SWITCHER_TONE = { home: 'teal', academics: 'violet', people: 'orange', finance: 'gold' } as const

function normalise(pathname: string): string {
  const path = pathname.replace(/\/+$/, '')
  return path === '' ? '/home' : path
}

function owns(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`)
}

function moduleOf(path: string): DockModule | null {
  return MODULES.find((m) => owns(path, `/${m}`)) ?? null
}

/**
 * Setup screens open pushed from the account sheet (§6.6), where the trip
 * leads back to it. Reached any other way, each goes back to the page that
 * owns it, the same place as the page's own back.
 */
const SETUP: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/settings$/, '/home'],
  [/^\/settings\//, '/settings'],
  [/^\/academics\/setup(\/|$)/, '/academics'],
  [/^\/finance\/configuration(\/|$)/, '/finance'],
  [/^\/people\/(access|roles)(\/|$)/, '/people'],
]

/** The parent a pushed screen goes back to when there is no history; null when the route is not pushed. */
export function pushedParent(pathname: string): string | null {
  const path = normalise(pathname)
  // A classroom's own screen (D7); `create` and `report-card` are siblings of the list.
  const classroom = /^\/academics\/classrooms\/([^/]+)$/.exec(path)
  if (classroom && classroom[1] !== 'create' && classroom[1] !== 'report-card') return '/academics/classrooms'
  // The calendar opens pushed from Today and the Academics overview (§6.7, D5).
  if (owns(path, '/calendar') || owns(path, '/academics/calendar')) return '/home'
  return SETUP.find(([re]) => re.test(path))?.[1] ?? null
}

/** The accountant's Invoices: a screen pushed from Today, not a place in their dock. */
const ACCOUNTANT_INVOICES = '/finance/invoices'

function allowedBy(env: DockEnv) {
  return (def: PlaceDef) => !env.allowed || env.allowed.has(def.id)
}

/** The place whose route is the longest prefix of the path; null when none owns it. */
function activeOf(path: string, defs: PlaceDef[]): string | null {
  if (path === '/home' || path.startsWith('/home/')) return defs.some((d) => d.id === TODAY.id) ? TODAY.id : null
  const best = defs.filter((d) => d.href !== TODAY.href && owns(path, d.href)).sort((a, b) => b.href.length - a.href.length)[0]
  return best?.id ?? null
}

function toPlaces(defs: PlaceDef[], activeId: string | null, badgeOf: (def: PlaceDef) => number): DockPlace[] {
  return defs.map((d) => ({ id: d.id, labelKey: d.labelKey, href: d.href, icon: d.icon, badge: d.id === activeId ? 0 : Math.max(0, badgeOf(d)) }))
}

export function deriveDock(
  pathname: string,
  search: Record<string, unknown>,
  persona: PhonePersona | null,
  counts: DockCounts = {},
  env: DockEnv = {},
): DockModel {
  const path = normalise(pathname)
  if (isTaskScreen(path, search) || env.keyboardOpen || env.hideTabBar) return { level: 'hidden' }

  const parent = pushedParent(path)
  if (parent) return { level: 'pushed', parent }
  if (!persona) return { level: 'portal' }
  // Invoices is not one of the accountant's places: Today's "invoices not issued yet" opens it pushed (#777 QA A-2).
  if (persona === 'accountant' && path === ACCOUNTANT_INVOICES) return { level: 'pushed', parent: TODAY.href }

  const allowed = allowedBy(env)
  const lead = persona === 'admin' || persona === 'principal'
  const module = lead ? moduleOf(path) : null
  if (module) {
    const defs = MODULE_PLACES[module].filter(allowed)
    if (defs.length > 0) {
      // Every route under the module belongs to one of its places; the rest are the Overview's (Curriculum, Calendar…).
      const activeId = activeOf(path, defs)
      const switcher = SCHOOL_LEAD.filter(allowed)
      const needs = moduleLead(module, counts, env)
      const badgeOf = (d: PlaceDef) => (needs && d.id === needs.placeId ? needs.count : 0)
      return { level: 'module', module, places: toPlaces(defs, activeId, badgeOf), activeId, switcher: toPlaces(switcher, null, () => 0) }
    }
  }

  const defs = LEVEL_1[persona].filter(allowed)
  const activeId = activeOf(path, defs)
  const badgeOf = (d: PlaceDef) => (d.lead ? moduleLead(d.lead, counts, env)?.count ?? 0 : d.count ? counts[d.count] ?? 0 : 0)
  return { level: 'root', places: toPlaces(defs, activeId, badgeOf), activeId }
}

function toNavItem(def: PlaceDef): NavItem {
  return {
    id: def.id,
    label: def.labelKey,
    href: def.href,
    icon: def.icon,
    permission: def.permission,
    requiresActiveSchool: def.requiresActiveSchool,
    requiresSchoolFeature: def.requiresSchoolFeature,
  }
}

const NAV_GROUPS = new Map<PhonePersona, NavItemGroup[]>()

/**
 * Every place the persona's dock can show, as nav groups for the sidebar's
 * own ABAC filter (`useSecureNavGroups`). One stable array per persona, since
 * the filter memoizes on it.
 */
export function dockNavGroups(persona: PhonePersona): NavItemGroup[] {
  let groups = NAV_GROUPS.get(persona)
  if (!groups) {
    const lead = persona === 'admin' || persona === 'principal'
    const defs = lead ? [...SCHOOL_LEAD, ...MODULES.flatMap((m) => MODULE_PLACES[m])] : LEVEL_1[persona]
    groups = [{ id: `dock-${persona}`, items: defs.map(toNavItem) }]
    NAV_GROUPS.set(persona, groups)
  }
  return groups
}
