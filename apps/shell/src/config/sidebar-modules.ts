/**
 * Sidebar Module Configuration
 * 
 * Defines navigation items for each module/context with ABAC permissions.
 * The sidebar dynamically renders items based on the active module and user permissions.
 * 
 * Role-Based Navigation:
 * - Administrators (TenantAdmin, Principal, Staff, Accountant) see the full admin navigation
 * - Teachers see educator-focused navigation
 * - Students see student portal navigation (grades, schedule, assignments)
 * - Parents see parent portal navigation (children's data, fees)
 * 
 * The home module is dynamically selected based on the user's role in their active school.
 */

import {
  GraduationCap,
  MessageSquareText,
  GalleryVerticalEnd,
  Users,
  Settings,
  School,
  UsersRound,
  CreditCard,
  Wallet,
  BadgePercent,
  type LucideIcon,
  Calendars,
  ClipboardPlus,
  ClipboardList,
  Calendar,
  Baby,
  Bug,
  History,
  CircleUser,
  SlidersHorizontal,
  ListChecks,
  KeyRound,
  Globe,
  Network,
  CalendarDays,
  Building2,
  UserCheck,
  FileSignature,
} from 'lucide-react'
import type { PlaceGlyphId } from '@edforge/ui'
import type { Action, Resource } from '@edforge/abac'
import type { GlobalRole, SchoolRole, UserIdentity } from '@edforge/types'
import { schoolsWithRole } from '../lib/school-roles'
import type { FeatureKey } from '@edforge/api-client/features'

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export interface NavItemPermission {
  action: Action
  resource: Resource
}

export interface NavItem {
  id: string
  label: string
  /** The full `nav:` key of the name, when it is not `sidebar.<id>` (a persona place, lib/persona-places). */
  labelKey?: string
  icon: LucideIcon
  /** EdForge's own place glyph (DK-14); the rail and the sidebar draw it in place of `icon`. */
  glyph?: PlaceGlyphId
  href?: string
  /** Other routes the item lights, when no item's own href owns them more closely (a record opened from it). */
  owns?: readonly string[]
  onClick?: () => void

  // ABAC Security
  permission?: NavItemPermission

  // Multi-tenant visibility - only show for these global roles
  tenantRoles?: GlobalRole[]

  // Also shown, despite tenantRoles, to a user who holds one of these roles at any school
  schoolRoles?: SchoolRole[]

  // School-specific visibility - requires an active school context
  requiresActiveSchool?: boolean

  // Shown only while the active school has this module switch on (`features.<name>`)
  requiresSchoolFeature?: 'staffAttendance'

  /** Shown only while the tenant's feature switch is on (`featureSwitches`, dark while it loads). */
  feature?: FeatureKey

  // Badge for notifications/counts
  badge?: number | string

  // Variant for styling (e.g., danger for delete actions)
  variant?: 'default' | 'danger'

  /** A last say on who sees the item, for audiences the role lists can't express. */
  visibleTo?: (user: UserIdentity, activeSchoolId: string | null) => boolean
}

export interface NavItemGroup {
  id: string
  label?: string  // Group header like "ACCOUNT", "WORKSPACE"
  /** Drawn below a rule (P-4: Calendar and Settings under the persona's places). */
  separated?: boolean
  items: NavItem[]
}

export interface ModuleConfig {
  id: SidebarModule
  title: string
  icon?: LucideIcon
  backTo?: { path: string; label: string }  // For non-home modules
  groups: NavItemGroup[]
}

export type SidebarModule =
  | 'home'
  | 'home-student'
  | 'home-parent'
  | 'settings'
  | 'academics'
  | 'finance'
  | 'people'
  | 'parent-portal'
  | 'student-portal'
  | 'schools'
  | 'calendar'

// ============================================================================
// HOME MODULE - Admin/Staff/Teacher dashboard navigation
// This is the default home module for administrative and educator roles.
// Students and Parents have their own tailored home modules below.
// ============================================================================

const homeModule: ModuleConfig = {
  id: 'home',
  // Staff call /home Today (P-1, S9-06): the tab title reads "Today · EdForge".
  title: 'Today',
  groups: [
    {
      id: 'main',
      items: [
        {
          id: 'academics',
          label: 'Academics',
          icon: School,
          href: '/academics',
          permission: { action: 'view', resource: 'students' },
        },
        {
          id: 'people',
          label: 'People',
          icon: UsersRound,
          href: '/people',
          permission: { action: 'view', resource: 'staff' },
        },
        {
          id: 'finance',
          label: 'Finance',
          icon: Wallet,
          href: '/finance',
          permission: { action: 'view', resource: 'billing' },
        },
        {
          id: 'calendar',
          label: 'Calendar',
          icon: CalendarDays,
          href: '/calendar',
          permission: { action: 'view', resource: 'calendar' },
        },
        // Analytics is PARKED (backend 403) — hidden from nav. The /analytics
        // route renders a placeholder.
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          href: '/settings',
          permission: { action: 'view', resource: 'settings' },
        },
      ],
    },
  ],
}

// ============================================================================
// STUDENT HOME MODULE - Student-specific dashboard navigation
// Students see their own academic data: grades, schedule, assignments
// ============================================================================

const studentHomeModule: ModuleConfig = {
  id: 'home-student',
  title: 'My Portal',
  groups: [
    {
      id: 'academics',
      label: 'MY ACADEMICS',
      items: [
        {
          id: 'my-grades',
          label: 'My Grades',
          icon: GraduationCap,
          href: '/student-portal/grades',
          permission: { action: 'view', resource: 'student-portal:grades' },
        },
        {
          id: 'my-attendance',
          label: 'My Attendance',
          icon: ClipboardPlus,
          href: '/student-portal/attendance',
          permission: { action: 'view', resource: 'student-portal:attendance' },
        },
        {
          id: 'my-schedule',
          label: 'My Schedule',
          icon: Calendar,
          href: '/student-portal/schedule',
          permission: { action: 'view', resource: 'student-portal:schedule' },
        },
      ],
    },
    {
      id: 'messages',
      items: [
        {
          id: 'messages',
          label: 'Messages',
          labelKey: 'phoneTabs.messages',
          icon: MessageSquareText,
          glyph: 'messages',
          href: '/messages',
          feature: 'acadSystemMessages',
        },
      ],
    },
    {
      id: 'account',
      items: [
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          href: '/settings',
          permission: { action: 'view', resource: 'settings' },
        },
      ],
    },
  ],
}

// ============================================================================
// PARENT HOME MODULE - Parent-specific dashboard navigation
// Parents see their children's academic data, fees, and school communications
// ============================================================================

const parentHomeModule: ModuleConfig = {
  id: 'home-parent',
  title: 'Family Portal',
  groups: [
    {
      id: 'children',
      label: 'MY CHILDREN',
      items: [
        {
          id: 'children-overview',
          label: 'Overview',
          icon: Baby,
          href: '/parent-portal',
          permission: { action: 'view', resource: 'parent-portal' },
        },
        {
          id: 'children-grades',
          label: 'Grades',
          icon: GraduationCap,
          href: '/parent-portal/grades',
          permission: { action: 'view', resource: 'parent-portal:grades' },
        },
        {
          id: 'children-attendance',
          label: 'Attendance',
          icon: ClipboardPlus,
          href: '/parent-portal/attendance',
          permission: { action: 'view', resource: 'parent-portal:attendance' },
        },
        {
          id: 'children-schedule',
          label: 'Schedule',
          icon: Calendar,
          href: '/parent-portal/schedule',
          permission: { action: 'view', resource: 'parent-portal:schedule' },
        },
      ],
    },
    {
      id: 'payments',
      label: 'PAYMENTS',
      items: [
        {
          id: 'fees',
          label: 'Fee Payments',
          icon: CreditCard,
          href: '/parent-portal/fees',
          permission: { action: 'view', resource: 'parent-portal:fees' },
        },
      ],
    },
    {
      id: 'messages',
      items: [
        {
          id: 'messages',
          label: 'Messages',
          labelKey: 'phoneTabs.messages',
          icon: MessageSquareText,
          glyph: 'messages',
          href: '/messages',
          feature: 'acadSystemMessages',
        },
      ],
    },
    {
      id: 'account',
      items: [
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          href: '/settings',
          permission: { action: 'view', resource: 'settings' },
        },
      ],
    },
  ],
}

// ============================================================================
// SETTINGS MODULE — three levels (D2): You, This school (the school picked in
// the header), Organization (every school; organization admins only, N2).
// A principal's people activity sits under This school.
// ============================================================================

/** Organization admins see every school's activity; a principal sees the header school's. */
const canSeeActivity = (user: UserIdentity, activeSchoolId: string | null) =>
  user.globalRole === 'TenantAdmin' || (!!activeSchoolId && schoolsWithRole(user, 'Principal').includes(activeSchoolId))

/**
 * Settings (#711 HIG IA, D1): You, This school and Organization, plus one
 * Activity log row. This one list drives the desktop sidebar (master) and the
 * phone root list. Settings holds you and organization-wide admin; a module's
 * setup lives in that module and is only linked from here: the school year,
 * periods, grades and rooms in Academics (S2-12), fees and gateways in
 * Finance. The school calendar is the top-level Calendar, not an Academics row.
 */
const settingsModule: ModuleConfig = {
  id: 'settings',
  title: 'Settings',
  icon: Settings,
  backTo: { path: '/home', label: 'Back to Today' },
  groups: [
    {
      id: 'you',
      label: 'You',
      items: [
        {
          id: 'my-account',
          label: 'Your profile',
          icon: CircleUser,
          href: '/settings/account',
          permission: { action: 'view', resource: 'settings' },
        },
        {
          id: 'preferences',
          label: 'Preferences',
          icon: SlidersHorizontal,
          href: '/settings/preferences',
          permission: { action: 'view', resource: 'settings' },
        },
        {
          id: 'security',
          label: 'Sign-in & security',
          icon: KeyRound,
          href: '/settings/security',
          permission: { action: 'view', resource: 'settings' },
        },
      ],
    },
    {
      id: 'this-school',
      label: 'This school',
      items: [
        {
          id: 'school-overview',
          label: 'School profile',
          icon: School,
          href: '/settings/school',
          permission: { action: 'view', resource: 'settings:school' },
          requiresActiveSchool: true,
        },
      ],
    },
    {
      id: 'organization',
      label: 'Organization',
      items: [
        {
          id: 'workspace-settings',
          label: 'Workspace',
          icon: Globe,
          href: '/settings/workspace',
          tenantRoles: ['TenantAdmin'],
        },
        {
          id: 'organization',
          label: 'Organization',
          icon: Network,
          href: '/settings/organization',
          tenantRoles: ['TenantAdmin'],
        },
        {
          // People, roles and activity: one People & access area (edforge#1884 / #1156).
          id: 'users-access',
          label: 'People & access',
          icon: UserCheck,
          href: '/settings/organization/access',
          tenantRoles: ['TenantAdmin'],
        },
        ...(import.meta.env.DEV
          ? [
              {
                id: 'auth-debug',
                label: 'Auth Debug',
                icon: Bug,
                href: '/settings/auth-debug',
                permission: { action: 'manage', resource: 'settings' },
                tenantRoles: ['TenantAdmin'],
              } satisfies NavItem,
            ]
          : []),
      ],
    },
    {
      id: 'activity',
      items: [
        {
          id: 'audit-trail',
          label: 'Activity log',
          icon: History,
          href: '/settings/audit',
          visibleTo: canSeeActivity,
        },
      ],
    },
  ],
}

// ============================================================================
// ACADEMICS MODULE - Academic management (Consolidated: 15 → 5 items)
// Design: Workflow-oriented grouping with tabs/sub-views within pages
// ============================================================================

const academicsModule: ModuleConfig = {
  id: 'academics',
  title: 'Academics',
  icon: GraduationCap,
  backTo: { path: '/home', label: 'Back to Today' },
  groups: [
    {
      id: 'main',
      items: [
        {
          id: 'academics-home',
          label: 'Overview',
          icon: GalleryVerticalEnd,
          href: '/academics',
          permission: { action: 'view', resource: 'students' },
        },
        {
          // Students: Directory main view; Enrollment/Profiles/Families as tabs
          id: 'students',
          label: 'Students',
          icon: UsersRound,
          href: '/academics/students',
          permission: { action: 'view', resource: 'students' },
          requiresActiveSchool: true,
        },
        {
          // Classrooms: Consolidated Scheduling + Grades + Attendance
          id: 'classrooms',
          label: 'Classrooms',
          icon: School,
          href: '/academics/classrooms',
          permission: { action: 'view', resource: 'classes' },
          requiresActiveSchool: true,
        },
        {
          // Exams: school + academic-year scoped exam management (term exams,
          // scores, result cards). School-scoped, not per-section.
          id: 'exams',
          label: 'Exams',
          icon: ClipboardList,
          href: '/academics/exams',
          permission: { action: 'view', resource: 'assessments' },
          requiresActiveSchool: true,
        },
        {
          // The school calendar lives at /calendar (#717 CA-01); Academics links
          // into it (P-4 sidebars board, S2-15).
          id: 'academics-calendar',
          label: 'Calendar',
          icon: CalendarDays,
          href: '/calendar',
          permission: { action: 'view', resource: 'calendar' },
          requiresActiveSchool: true,
        },
      ],
    },
    {
      // The header school's structure (#711 PR-5): one hub for its four steps (SET-B1).
      id: 'setup',
      label: 'Setup',
      items: [
        {
          id: 'academics-setup',
          label: 'School setup',
          icon: ListChecks,
          href: '/academics/setup',
          permission: { action: 'edit', resource: 'scheduling' },
          requiresActiveSchool: true,
        },
      ],
    },
  ],
}

const financeModule: ModuleConfig = {
  id: 'finance',
  title: 'Finance',
  icon: Wallet,
  backTo: { path: '/home', label: 'Back to Today' },
  groups: [
    {
      id: 'main',
      items: [
        { id: 'finance-home', label: 'Overview', icon: GalleryVerticalEnd, href: '/finance', permission: { action: 'view', resource: 'billing' } },
        // Credit notes and Fees billed twice open from links on the Overview and
        // Invoices pages (P-4 sidebars board, S2-15). Family agreements are a
        // place of their own (Round 4, C-08).
        { id: 'invoices', label: 'Invoices', icon: CreditCard, href: '/finance/invoices', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'student-accounts', label: 'Student accounts', icon: UsersRound, href: '/finance/accounts', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'payments', label: 'Payments', icon: Wallet, href: '/finance/payments', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'agreements', label: 'Agreements', icon: FileSignature, href: '/finance/agreements', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
      ],
    },
    {
      id: 'setup',
      label: 'Setup',
      items: [
        { id: 'fee-structures', label: 'Fee structures', icon: CreditCard, href: '/finance/configuration/fee-structures', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'discount-rules', label: 'Discount rules', icon: BadgePercent, href: '/finance/configuration/discount-rules', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
      ],
    },
  ],
}

// ============================================================================
// PEOPLE MODULE - Staff and user management (Consolidated: 10 → 2 items)
// Design: Departments as filter, Tasks moved to Dashboard, HR as tabbed view
// ============================================================================

const peopleModule: ModuleConfig = {
  id: 'people',
  title: 'People',
  icon: Users,
  backTo: { path: '/home', label: 'Back to Today' },
  groups: [
    {
      id: 'main',
      items: [
        {
          id: 'people-home',
          label: 'Overview',
          icon: GalleryVerticalEnd,
          href: '/people',
          permission: { action: 'view', resource: 'staff' },
        },
        {
          // Staff: the roster on the page kit (People redesign P1)
          id: 'staff-directory',
          label: 'Staff',
          icon: UsersRound,
          href: '/people/staff',
          permission: { action: 'view', resource: 'staff' },
          requiresActiveSchool: true,
        },
        {
          // Leave: the school's month of leave and the requests to answer (People redesign P4)
          id: 'people-leave',
          label: 'Leave',
          icon: Calendar,
          href: '/people/leave',
          permission: { action: 'view', resource: 'staff' },
          requiresActiveSchool: true,
        },
        // HR Admin nav intentionally omitted — HR administration (payroll,
        // reviews, contracts) is out of scope for V1 and ships in a later
        // release. Don't surface a non-shippable placeholder in the nav.
      ],
    },
  ],
}

// ============================================================================
// STUDENT PORTAL MODULE - For navigating from sub-pages back to student home
// ============================================================================

const studentPortalModule: ModuleConfig = {
  id: 'student-portal',
  title: 'Student Portal',
  icon: GraduationCap,
  backTo: { path: '/home', label: 'Back to Today' },
  groups: [
    {
      id: 'academics',
      label: 'MY ACADEMICS',
      items: [
        {
          id: 'my-grades',
          label: 'My Grades',
          icon: GraduationCap,
          href: '/student-portal/grades',
          permission: { action: 'view', resource: 'student-portal:grades' },
        },
        {
          id: 'my-attendance',
          label: 'My Attendance',
          icon: ClipboardPlus,
          href: '/student-portal/attendance',
          permission: { action: 'view', resource: 'student-portal:attendance' },
        },
        {
          id: 'my-schedule',
          label: 'My Schedule',
          icon: Calendar,
          href: '/student-portal/schedule',
          permission: { action: 'view', resource: 'student-portal:schedule' },
        },
      ],
    },
  ],
}

// ============================================================================
// PARENT PORTAL MODULE - For navigating from sub-pages back to parent home
// ============================================================================

const parentPortalModule: ModuleConfig = {
  id: 'parent-portal',
  title: 'Family Portal',
  icon: Baby,
  backTo: { path: '/home', label: 'Back to Today' },
  groups: [
    {
      id: 'children',
      label: 'MY CHILDREN',
      items: [
        {
          id: 'view-grades',
          label: 'Grades',
          icon: GraduationCap,
          href: '/parent-portal/grades',
          permission: { action: 'view', resource: 'parent-portal:grades' },
        },
        {
          id: 'view-attendance',
          label: 'Attendance',
          icon: ClipboardPlus,
          href: '/parent-portal/attendance',
          permission: { action: 'view', resource: 'parent-portal:attendance' },
        },
        {
          id: 'view-schedule',
          label: 'Schedule',
          icon: Calendars,
          href: '/parent-portal/schedule',
          permission: { action: 'view', resource: 'parent-portal:schedule' },
        },
      ],
    },
    {
      id: 'payments',
      label: 'PAYMENTS',
      items: [
        {
          id: 'fees',
          label: 'Fee Payments',
          icon: CreditCard,
          href: '/parent-portal/fees',
          permission: { action: 'view', resource: 'parent-portal:fees' },
        },
      ],
    },
  ],
}

// ============================================================================
// SCHOOLS - the organization admin's Schools hub on phones (#717 §11.7).
// No sections: the hub is one screen, and desktop redirects to Settings.
// ============================================================================

// ============================================================================
// CALENDAR - the school calendar at /calendar (#717 CA-01). Its own sidebar
// and layers live inside the page, so the module has no sections.
// ============================================================================

const calendarModule: ModuleConfig = {
  id: 'calendar',
  title: 'Calendar',
  icon: CalendarDays,
  backTo: { path: '/home', label: 'Back to Today' },
  groups: [],
}

const schoolsModule: ModuleConfig = {
  id: 'schools',
  title: 'Schools',
  icon: Building2,
  groups: [],
}

// ============================================================================
// MODULE REGISTRY
// ============================================================================

export const SIDEBAR_MODULES: Record<SidebarModule, ModuleConfig> = {
  home: homeModule,
  'home-student': studentHomeModule,
  'home-parent': parentHomeModule,
  settings: settingsModule,
  academics: academicsModule,
  finance: financeModule,
  people: peopleModule,
  'student-portal': studentPortalModule,
  'parent-portal': parentPortalModule,
  schools: schoolsModule,
  calendar: calendarModule,
}

const settingsGroup = (id: string) => settingsModule.groups.find((g) => g.id === id)?.items ?? []

/**
 * Settings on the rail and the sidebar (P-4, S7-11): its own groups, the
 * activity log closing Organization as on the board. One stable array, since
 * the ABAC filter memoizes on it.
 */
export const SETTINGS_WIDE_GROUPS: NavItemGroup[] = settingsModule.groups
  .filter((g) => g.id !== 'activity')
  .map((g) => (g.id === 'organization' ? { ...g, items: [...g.items, ...settingsGroup('activity')] } : g))

/**
 * Get module config by ID
 */
export function getModuleConfig(moduleId: SidebarModule): ModuleConfig {
  return SIDEBAR_MODULES[moduleId]
}

/**
 * Get the home module for a specific school role.
 * Convenience wrapper around getHomeModuleForRole.
 * 
 * @param schoolRole - The user's role in a specific school
 * @returns The module ID for the appropriate home experience
 */
export function getHomeModuleForSchoolRole(schoolRole: SchoolRole | null): SidebarModule {
  if (!schoolRole) return 'home'

  switch (schoolRole) {
    case 'Student':
      return 'home-student'
    case 'Parent':
      return 'home-parent'
    default:
      return 'home'
  }
}

/**
 * Detect which module should be active based on pathname.
 * Note: This returns the base module ID. For home routes,
 * the actual module to use depends on the user's role.
 */
export function detectModuleFromPath(pathname: string): SidebarModule {
  if (pathname.startsWith('/settings')) return 'settings'
  if (pathname.startsWith('/academics')) return 'academics'
  if (pathname.startsWith('/finance')) return 'finance'
  if (pathname.startsWith('/people')) return 'people'
  if (pathname.startsWith('/student-portal')) return 'student-portal'
  if (pathname.startsWith('/parent-portal')) return 'parent-portal'
  if (pathname === '/schools' || pathname.startsWith('/schools/')) return 'schools'
  if (pathname === '/calendar' || pathname.startsWith('/calendar/')) return 'calendar'
  return 'home'
}

/**
 * Check if a module ID represents a home module variant.
 * Used to determine if we're on a "home" context even with role-specific modules.
 */
export function isHomeModule(moduleId: SidebarModule): boolean {
  return moduleId === 'home' || moduleId === 'home-student' || moduleId === 'home-parent'
}
