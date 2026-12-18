/**
 * The persona's places (P-4, S7-01): one config for the phone dock, the
 * tablet rail and the desktop sidebar, so the three never disagree on what a
 * role's places are, what they are called, who may open them or which Needs
 * you count they carry.
 *
 * Level 1 is the role's places: Today, Academics, People and Finance for an
 * organization admin; Today, Academics and People for a principal; Today,
 * Classrooms and Students for a teacher; Today, Payments, Invoices and
 * Accounts for an accountant. The rail and the sidebar add Calendar and
 * Settings (the accountant's also list Finance's Payment plans and Fee
 * setup under the places); the dock has the account circle instead.
 *
 * Level 2 is a module's places, for the admin and the principal only. The
 * dock shows its four (`MODULE_PLACES`); the rail and the sidebar show the
 * module's own sidebar (config/sidebar-modules), each dock place naming the
 * sidebar item it is (`sidebarId`), so a Needs you count lands on the same
 * place everywhere.
 */
import type { LucideIcon } from 'lucide-react'
import type { PlaceGlyphId } from '@edforge/ui'
import { CalendarDays, CalendarX, ClipboardCheck, Clock, Coins, CreditCard, FileSignature, FileText, GraduationCap, Home, LayoutGrid, MessageSquareText, Presentation, Receipt, Settings, UserCheck, UsersRound, Wallet } from 'lucide-react'
import type { NavItem, NavItemGroup } from '../config/sidebar-modules'
import { basePersona, type PhonePersona, type PortalPersona } from './phone-persona'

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

export type CountKey = keyof DockCounts

export interface PlaceDef {
  id: string
  /** i18n key under `nav:phoneTabs`: the dock's (short) name. */
  labelKey: string
  /** Full `nav:` key of the name on the rail and the sidebar, when it is not the dock's ("Student accounts"). */
  wideLabelKey?: string
  href: string
  /** Other routes the place lights when no place's own href owns them more closely (the kit's sub-places on touch). */
  owns?: readonly string[]
  icon: LucideIcon
  /** EdForge's own glyph for the place (DK-14), the same in the dock, the rail and the sidebar. */
  glyph?: PlaceGlyphId
  permission?: NavItem['permission']
  requiresActiveSchool?: boolean
  requiresSchoolFeature?: NavItem['requiresSchoolFeature']
  /** The tenant feature switch the place waits on. */
  feature?: NavItem['feature']
  /** A place counted on its own (the teacher's Classrooms, the accountant's Accounts). */
  count?: CountKey
  /** A Level 1 module place: its badge is the module's lead count (§4.5). */
  lead?: DockModule
  /** A Level 2 dock place: the module sidebar item it is. */
  sidebarId?: string
}

const STUDENTS_VIEW = { action: 'view', resource: 'students' } as const
const BILLING_VIEW = { action: 'view', resource: 'billing' } as const
const BILLING_MANAGE = { action: 'manage', resource: 'billing' } as const
const STAFF_VIEW = { action: 'view', resource: 'staff' } as const

/** Payment plans and credit notes are an account's records (the kit's `parent: 'accounts'`). */
const ACCOUNTS_OWN = ['/finance/agreements', '/finance/credit-notes'] as const

const TODAY: PlaceDef = { id: 'home', labelKey: 'today', href: '/home', icon: Home, glyph: 'today' }

const ACADEMICS: PlaceDef = { id: 'academics', labelKey: 'academics', href: '/academics', icon: GraduationCap, glyph: 'academics', permission: STUDENTS_VIEW, lead: 'academics' }
const PEOPLE: PlaceDef = { id: 'people', labelKey: 'people', href: '/people', icon: UsersRound, glyph: 'people', permission: STAFF_VIEW, lead: 'people' }
const FINANCE: PlaceDef = { id: 'finance', labelKey: 'finance', href: '/finance', icon: Wallet, glyph: 'finance', permission: BILLING_VIEW, lead: 'finance' }

const CALENDAR: PlaceDef = { id: 'calendar', labelKey: 'calendar', wideLabelKey: 'sidebar.calendar', href: '/calendar', icon: CalendarDays, glyph: 'calendar', permission: { action: 'view', resource: 'calendar' } }

/** Each persona's Level 1, in order. A principal has no Finance place (P-4); Finance stays reachable by its URL. */
export const LEVEL_1: Record<PhonePersona, PlaceDef[]> = {
  admin: [TODAY, ACADEMICS, PEOPLE, FINANCE],
  principal: [TODAY, ACADEMICS, PEOPLE],
  teacher: [
    TODAY,
    { id: 'classes', labelKey: 'classes', wideLabelKey: 'phoneTabs.classrooms', href: '/academics/classrooms', icon: Presentation, glyph: 'classes', permission: STUDENTS_VIEW, count: 'classesNotMarked' },
    { id: 'students', labelKey: 'students', href: '/academics/students', icon: GraduationCap, glyph: 'students', permission: STUDENTS_VIEW },
    CALENDAR,
  ],
  vp: [TODAY, ACADEMICS, PEOPLE, CALENDAR],
  staff: [TODAY, CALENDAR, PEOPLE],
  // The accountant's places are Finance's own (DK-14 board): Invoices is a place with the drafts to issue on it; a
  // standing count such as accounts overdue carries no badge.
  accountant: [
    TODAY,
    { id: 'payments', labelKey: 'payments', href: '/finance/payments', icon: Receipt, glyph: 'payments', permission: BILLING_VIEW },
    { id: 'invoices', labelKey: 'invoices', href: '/finance/invoices', icon: FileText, glyph: 'invoices', permission: BILLING_VIEW, requiresActiveSchool: true, count: 'invoicesToIssue' },
    { id: 'accounts', labelKey: 'accounts', href: '/finance/accounts', owns: ACCOUNTS_OWN, icon: Coins, glyph: 'accounts', permission: BILLING_VIEW },
  ],
}

/**
 * Students' and parents' places (ds ROOT.parent: Today, Fees, Messages,
 * Calendar). Messages shows while the school's messages are switched on
 * (acadSystemMessages); a place with nowhere to go is not drawn. A family's Today is
 * the family overview; its other pages (grades, attendance, schedule) open
 * from there and keep Today lit. A student's places are their own pages.
 */
export const PORTAL_PLACES: Record<PortalPersona, PlaceDef[]> = {
  parent: [
    { id: 'home', labelKey: 'today', href: '/parent-portal', icon: Home, glyph: 'today', permission: { action: 'view', resource: 'parent-portal' } },
    { id: 'fees', labelKey: 'fees', href: '/parent-portal/fees', icon: Wallet, glyph: 'fees', permission: { action: 'view', resource: 'parent-portal:fees' } },
    { id: 'messages', labelKey: 'messages', href: '/messages', icon: MessageSquareText, glyph: 'messages', feature: 'acadSystemMessages' },
    CALENDAR,
  ],
  student: [
    TODAY,
    { id: 'grades', labelKey: 'grades', href: '/student-portal/grades', icon: GraduationCap, glyph: 'exams', permission: { action: 'view', resource: 'student-portal:grades' } },
    { id: 'attendance', labelKey: 'attendance', href: '/student-portal/attendance', icon: ClipboardCheck, glyph: 'attendance', permission: { action: 'view', resource: 'student-portal:attendance' } },
    { id: 'schedule', labelKey: 'schedule', href: '/student-portal/schedule', icon: CalendarDays, glyph: 'calendar', permission: { action: 'view', resource: 'student-portal:schedule' } },
  ],
}

const PORTAL_GROUPS = new Map<PortalPersona, NavItemGroup[]>()

/** A family's or a student's places as nav groups for the sidebar's ABAC filter. One stable array each. */
export function portalNavGroups(persona: PortalPersona): NavItemGroup[] {
  let groups = PORTAL_GROUPS.get(persona)
  if (!groups) {
    groups = [{ id: `portal-${persona}`, items: PORTAL_PLACES[persona].map((d) => toNavItem(d, false)) }]
    PORTAL_GROUPS.set(persona, groups)
  }
  return groups
}

/** The admin and the principal go down into a module (Level 2); a teacher and an accountant stay on Level 1. */
export function hasModuleLevel(persona: PhonePersona | null): persona is 'admin' | 'principal' | 'vp' {
  return persona !== null && (basePersona(persona) === 'admin' || basePersona(persona) === 'principal')
}

/** Each module's four dock places (D3: Curriculum is an Overview tile), gated like the sidebar's items. */
export const MODULE_PLACES: Record<DockModule, PlaceDef[]> = {
  academics: [
    { id: 'academics:overview', labelKey: 'overview', href: '/academics', icon: LayoutGrid, glyph: 'overview', permission: STUDENTS_VIEW, sidebarId: 'academics-home' },
    { id: 'academics:students', labelKey: 'students', href: '/academics/students', icon: GraduationCap, glyph: 'students', permission: STUDENTS_VIEW, requiresActiveSchool: true, sidebarId: 'students' },
    { id: 'academics:classes', labelKey: 'classes', href: '/academics/classrooms', icon: Presentation, glyph: 'classes', permission: { action: 'view', resource: 'classes' }, requiresActiveSchool: true, sidebarId: 'classrooms' },
    { id: 'academics:exams', labelKey: 'exams', href: '/academics/exams', icon: ClipboardCheck, glyph: 'exams', permission: { action: 'view', resource: 'assessments' }, requiresActiveSchool: true, sidebarId: 'exams' },
  ],
  finance: [
    { id: 'finance:overview', labelKey: 'overview', href: '/finance', icon: LayoutGrid, glyph: 'overview', permission: BILLING_VIEW, sidebarId: 'finance-home' },
    { id: 'finance:payments', labelKey: 'payments', href: '/finance/payments', icon: Receipt, glyph: 'payments', permission: BILLING_VIEW, requiresActiveSchool: true, sidebarId: 'payments' },
    { id: 'finance:invoices', labelKey: 'invoices', href: '/finance/invoices', icon: FileText, glyph: 'invoices', permission: BILLING_VIEW, requiresActiveSchool: true, sidebarId: 'invoices' },
    { id: 'finance:accounts', labelKey: 'accounts', href: '/finance/accounts', owns: ACCOUNTS_OWN, icon: Coins, glyph: 'accounts', permission: BILLING_VIEW, requiresActiveSchool: true, sidebarId: 'student-accounts' },
  ],
  people: [
    { id: 'people:overview', labelKey: 'overview', href: '/people', icon: LayoutGrid, glyph: 'overview', permission: STAFF_VIEW, sidebarId: 'people-home' },
    { id: 'people:staff', labelKey: 'staff', href: '/people/staff', icon: UserCheck, glyph: 'staff', permission: STAFF_VIEW, requiresActiveSchool: true, sidebarId: 'staff-directory' },
    { id: 'people:leave', labelKey: 'leave', href: '/people/leave', icon: CalendarX, glyph: 'leave', permission: STAFF_VIEW, requiresActiveSchool: true, sidebarId: 'people-leave' },
    { id: 'people:attendance', labelKey: 'attendance', href: '/people/attendance', icon: Clock, glyph: 'attendance', permission: STAFF_VIEW, requiresActiveSchool: true, requiresSchoolFeature: 'staffAttendance' },
  ],
}

export const MODULES = Object.keys(MODULE_PLACES) as DockModule[]

/**
 * Each module's Needs you counts in their Needs you order, with the place each
 * belongs to on Level 2. The module's badge is its lead item (§4.5): the
 * first that needs someone. An item the shell can't know yet stops the
 * search: the lead is then unknown, and the module shows no badge rather
 * than the next item's.
 */
export const MODULE_NEEDS: Record<DockModule, ReadonlyArray<readonly [CountKey, string]>> = {
  academics: [['classesNotMarked', 'academics:classes'], ['examsToPublish', 'academics:exams']],
  // Accounts overdue more than 30 days: the dashboard summary's `overdueAccounts` (shoaibrain/edforge#1610);
  // unknown from an older server, and Finance then shows none.
  finance: [['accountsOverdue30', 'finance:accounts'], ['invoicesToIssue', 'finance:invoices']],
  people: [['staffCantSignIn', 'people:staff']],
}

/** Place ids that passed the sidebar's ABAC filter; undefined allows every place. */
export type AllowedPlaces = ReadonlySet<string> | undefined

/** The module's lead Needs you count and the Level 2 place it belongs to; null when none is known to need anyone. */
export function moduleLead(module: DockModule, counts: DockCounts, allowed?: AllowedPlaces): { count: number; placeId: string } | null {
  for (const [key, placeId] of MODULE_NEEDS[module]) {
    if (allowed && !allowed.has(placeId)) continue
    const count = counts[key]
    if (count === undefined) return null
    if (count > 0) return { count, placeId }
  }
  return null
}

/** The module a path sits in, when it is one of the three. */
export function moduleOfPath(pathname: string): DockModule | null {
  return MODULES.find((m) => pathname === `/${m}` || pathname.startsWith(`/${m}/`)) ?? null
}

// ============================================================================
// THE RAIL AND THE SIDEBAR (tablet and desktop)
// ============================================================================

const SETTINGS: PlaceDef = { id: 'settings', labelKey: 'settings', wideLabelKey: 'sidebar.settings', href: '/settings', icon: Settings, glyph: 'settings', permission: { action: 'view', resource: 'settings' } }

/** What the rail and the sidebar add under Level 1 (the dock has the account circle instead). */
/** Staff conversations (gap 2): a place on the rail and the sidebar while acadConversations is on; a phone reaches it from Today. */
const STAFF_MESSAGES: PlaceDef = { id: 'messages', labelKey: 'messages', wideLabelKey: 'sidebar.messages', href: '/messages/conversations', owns: ['/messages'], icon: MessageSquareText, glyph: 'messages', feature: 'acadConversations' }

const WIDE_EXTRAS: Record<PhonePersona, PlaceDef[]> = {
  admin: [STAFF_MESSAGES, CALENDAR, SETTINGS],
  principal: [STAFF_MESSAGES, CALENDAR, SETTINGS],
  vp: [STAFF_MESSAGES, SETTINGS],
  staff: [STAFF_MESSAGES, SETTINGS],
  // The teacher's Calendar is one of their places.
  teacher: [STAFF_MESSAGES, SETTINGS],
  accountant: [STAFF_MESSAGES, CALENDAR, SETTINGS],
}

/** Finance's sidebar-only pages (the kit's `more`): Payment plans, and Fee setup for those who set fees. Reports waits for its page. */
const PAYMENT_PLANS: PlaceDef = { id: 'finance:payment-plans', labelKey: 'paymentPlans', href: '/finance/agreements', icon: FileSignature, permission: BILLING_VIEW, requiresActiveSchool: true, sidebarId: 'agreements' }
const FEE_SETUP: PlaceDef = { id: 'finance:fee-setup', labelKey: 'feeSetup', href: '/finance/configuration/fee-structures', owns: ['/finance/configuration'], icon: CreditCard, glyph: 'fees', permission: BILLING_MANAGE, requiresActiveSchool: true, sidebarId: 'fee-structures' }
const FINANCE_MORE: PlaceDef[] = [PAYMENT_PLANS, FEE_SETUP]

function toNavItem(def: PlaceDef, wide: boolean): NavItem {
  return {
    id: def.id,
    label: def.labelKey,
    labelKey: wide ? def.wideLabelKey ?? `phoneTabs.${def.labelKey}` : undefined,
    href: def.href,
    owns: def.owns,
    icon: def.icon,
    glyph: def.glyph,
    permission: def.permission,
    requiresActiveSchool: def.requiresActiveSchool,
    requiresSchoolFeature: def.requiresSchoolFeature,
    feature: def.feature,
  }
}

const WIDE_GROUPS = new Map<PhonePersona, NavItemGroup[]>()

/**
 * The persona's Level 1 on the rail and the sidebar, as nav groups for the
 * sidebar's own ABAC filter: the places (the accountant's with Finance's
 * sidebar-only pages), then Calendar and Settings below a rule. One stable array per persona,
 * since the filter memoizes on it.
 */
export function wideNavGroups(persona: PhonePersona): NavItemGroup[] {
  let groups = WIDE_GROUPS.get(persona)
  if (!groups) {
    // An accountant's places are Finance's own, so Finance's other pages sit under them (the kit's sidebar).
    const defs = persona === 'accountant' ? [...LEVEL_1[persona], ...FINANCE_MORE] : LEVEL_1[persona]
    groups = [{ id: 'places', items: defs.map((d) => toNavItem(d, true)) }]
    groups.push({ id: 'more', separated: true, items: WIDE_EXTRAS[persona].map((d) => toNavItem(d, true)) })
    WIDE_GROUPS.set(persona, groups)
  }
  return groups
}

const MODULE_MORE: Record<DockModule, PlaceDef[]> = {
  academics: [],
  people: [],
  finance: FINANCE_MORE,
}

const MODULE_GROUPS = new Map<DockModule, NavItemGroup[]>()

/**
 * A module's pages in the sidebar, opened in place under its place: the same
 * four as the dock (Overview, then three), plus the kit's extra pages, so the
 * dock and the sidebar never disagree. Each item keeps the module sidebar's id
 * (`sidebarId`), so a Needs you count lands on the same page everywhere.
 */
export function moduleNavGroups(module: DockModule): NavItemGroup[] {
  let groups = MODULE_GROUPS.get(module)
  if (!groups) {
    const defs = [...MODULE_PLACES[module], ...MODULE_MORE[module]]
    groups = [{ id: `pages-${module}`, items: defs.map((d) => ({ ...toNavItem(d, true), id: d.sidebarId ?? d.id })) }]
    MODULE_GROUPS.set(module, groups)
  }
  return groups
}

const DOCK_GROUPS = new Map<PhonePersona, NavItemGroup[]>()

/**
 * Every place the persona's dock can show, as nav groups for the sidebar's
 * own ABAC filter (`useSecureNavGroups`). One stable array per persona.
 */
export function dockNavGroups(persona: PhonePersona): NavItemGroup[] {
  let groups = DOCK_GROUPS.get(persona)
  if (!groups) {
    const defs = hasModuleLevel(persona) ? [...LEVEL_1[persona], ...MODULES.flatMap((m) => MODULE_PLACES[m])] : LEVEL_1[persona]
    groups = [{ id: `dock-${persona}`, items: defs.map((d) => toNavItem(d, false)) }]
    DOCK_GROUPS.set(persona, groups)
  }
  return groups
}

/**
 * The place that owns the path: the longest href or `owns` route it sits
 * under, an href winning a tie; Today owns only /home.
 */
export function placeOwning<T extends { id: string; href?: string; owns?: readonly string[] }>(pathname: string, places: readonly T[]): T | null {
  const path = pathname.replace(/\/+$/, '') || '/home'
  if (path === TODAY.href || path.startsWith(`${TODAY.href}/`)) return places.find((p) => p.id === TODAY.id) ?? null
  const under = (route: string) => path === route || path.startsWith(`${route}/`)
  let best: T | null = null
  let bestLength = 0
  for (const place of places) {
    if (place.href && place.href !== TODAY.href && under(place.href) && place.href.length > bestLength) {
      best = place
      bestLength = place.href.length
    }
  }
  for (const place of places) {
    const own = place.owns?.filter(under).reduce((a, r) => Math.max(a, r.length), 0) ?? 0
    if (own > bestLength) {
      best = place
      bestLength = own
    }
  }
  return best
}

// ============================================================================
// BADGES ON THE RAIL AND THE SIDEBAR (S7-09)
// ============================================================================

/**
 * The Needs you badges of the rail and the sidebar, by nav item id. Level 1:
 * a module place carries the module's lead count (§4.5), a counted place its
 * own (the teacher's Classrooms, the accountant's Accounts). Level 2: each
 * Needs you item on the sidebar item it is (P-4: Classrooms 6, Exams 2). An
 * unknown or zero count draws no badge; Settings, Calendar and the portals
 * draw none.
 */
export function wideBadges(
  view: { kind: 'places' | 'module'; moduleId: string; persona: PhonePersona | null },
  counts: DockCounts,
  allowed?: AllowedPlaces,
): Map<string, number> {
  const badges = new Map<string, number>()
  const { persona } = view
  if (!persona) return badges
  if (view.kind === 'places') {
    for (const def of LEVEL_1[persona]) {
      const count = def.lead ? moduleLead(def.lead, counts, allowed)?.count : def.count ? counts[def.count] : undefined
      if (count) badges.set(def.id, count)
    }
    return badges
  }
  const module = MODULES.find((m) => m === view.moduleId)
  if (!module || !hasModuleLevel(persona)) return badges
  for (const [key, placeId] of MODULE_NEEDS[module]) {
    const count = counts[key]
    const sidebarId = MODULE_PLACES[module].find((p) => p.id === placeId)?.sidebarId
    if (count && sidebarId && (!allowed || allowed.has(placeId))) badges.set(sidebarId, count)
  }
  return badges
}
