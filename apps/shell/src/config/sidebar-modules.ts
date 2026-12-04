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
  GalleryVerticalEnd,
  Users,
  Settings,
  School,
  UsersRound,
  CreditCard,
  Wallet,
  FileSignature,
  TicketPercent,
  BadgePercent,
  type LucideIcon,
  Calendars,
  ClipboardPlus,
  ClipboardList,
  BookOpen,
  Calendar,
  Baby,
  Bug,
  Paintbrush,
  BarChart3,
  History,
  CircleUser,
  SlidersHorizontal,
  KeyRound,
  Globe,
  Network,
  CalendarDays,
  BellRing,
  ClipboardCheck,
  Layers,
  Building2,
  UserCheck,
  ShieldUser,
  Clock,
  Presentation,
  LayoutGrid,
  Coins,
  ReceiptText,
  Shield,
  User,
  Bell,
} from 'lucide-react'
import type { Action, Resource } from '@edforge/abac'
import type { CrayonHue } from '@edforge/ui'
import type { CalendarFlag } from '@edforge/config/calendar-flags'
import type { GlobalRole, RoleCategory, SchoolRole, UserIdentity } from '@edforge/types'
import { schoolsWithRole } from '../lib/school-roles'
import type { PhonePersona } from '../lib/phone-persona'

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
  icon: LucideIcon
  href?: string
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

  // Shown only while this calendar rollout flag (FL-01) is on for the tenant
  requiresCalendarFlag?: CalendarFlag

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
  | 'analytics'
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
  title: 'Home',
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
          requiresCalendarFlag: 'calendarHomes',
        },
        // Analytics is PARKED (backend 403) — hidden from nav. The /analytics
        // route renders a placeholder. See docs/deferred/parked-mfes.md.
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
 * Settings (#711 HIG IA): ten rows in three groups plus one Activity log row.
 * This one list drives the desktop sidebar (master) and the phone root list,
 * so no link ever appears twice. Grades, rooms, users and roles belong to
 * their modules (PR-5); module shortcuts (fees, gateways) live in Finance.
 */
const settingsModule: ModuleConfig = {
  id: 'settings',
  title: 'Settings',
  icon: Settings,
  backTo: { path: '/home', label: 'Back to Home' },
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
        {
          id: 'school-year',
          label: 'Calendar & terms',
          icon: CalendarDays,
          href: '/settings/school/year',
          permission: { action: 'view', resource: 'settings:school' },
          requiresActiveSchool: true,
        },
        {
          id: 'school-attendance',
          label: 'Attendance policy',
          icon: ClipboardCheck,
          href: '/settings/school/attendance',
          permission: { action: 'view', resource: 'settings:school' },
          requiresActiveSchool: true,
        },
        {
          id: 'branding',
          label: 'Branding',
          icon: Paintbrush,
          href: '/settings/branding',
          permission: { action: 'view', resource: 'branding' },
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
  backTo: { path: '/home', label: 'Back to Home' },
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
          // Curriculum: Courses main view; Grade Levels/Standards in "Configure"
          id: 'curriculum',
          label: 'Curriculum',
          icon: BookOpen,
          href: '/academics/curriculum',
          permission: { action: 'view', resource: 'courses' },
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
          // The school calendar lives at /calendar (#717 CA-01); Academics links into it.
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
      // The header school's structure, moved here from Settings (#711 PR-5).
      id: 'setup',
      label: 'Setup',
      items: [
        {
          // The school year planner (#717 SY-01), for those who can change it.
          id: 'academics-year',
          label: 'School year',
          icon: CalendarDays,
          href: '/academics/setup/year',
          permission: { action: 'edit', resource: 'scheduling' },
          requiresActiveSchool: true,
        },
        {
          // Periods and bells (#717 PD-01): the period sets, read only for now.
          id: 'academics-periods',
          label: 'Periods and bells',
          icon: BellRing,
          href: '/academics/setup/periods',
          permission: { action: 'edit', resource: 'scheduling' },
          requiresActiveSchool: true,
        },
        {
          id: 'school-grades',
          label: 'Grades and classes',
          icon: Layers,
          href: '/academics/setup/grades',
          permission: { action: 'view', resource: 'settings:school' },
          requiresActiveSchool: true,
        },
        {
          id: 'school-rooms',
          label: 'Rooms and departments',
          icon: Building2,
          href: '/academics/setup/rooms',
          permission: { action: 'view', resource: 'settings:school' },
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
  backTo: { path: '/home', label: 'Back to Home' },
  groups: [
    {
      id: 'main',
      items: [
        { id: 'finance-home', label: 'Overview', icon: GalleryVerticalEnd, href: '/finance', permission: { action: 'view', resource: 'billing' } },
      ],
    },
    {
      id: 'billing',
      label: 'BILLING',
      items: [
        { id: 'invoices', label: 'Invoices', icon: CreditCard, href: '/finance/invoices', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'student-accounts', label: 'Student Accounts', icon: UsersRound, href: '/finance/accounts', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'payments', label: 'Payments', icon: Wallet, href: '/finance/payments', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'agreements', label: 'Agreements', icon: FileSignature, href: '/finance/agreements', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'credit-notes', label: 'Credit Notes', icon: TicketPercent, href: '/finance/credit-notes', permission: { action: 'view', resource: 'billing' }, requiresActiveSchool: true },
      ],
    },
    {
      id: 'configuration',
      label: 'CONFIGURATION',
      items: [
        { id: 'fee-structures', label: 'Fee Structures', icon: CreditCard, href: '/finance/configuration/fee-structures', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
        { id: 'discount-rules', label: 'Discount Rules', icon: BadgePercent, href: '/finance/configuration/discount-rules', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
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
  backTo: { path: '/home', label: 'Back to Home' },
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
        {
          // Staff attendance (hajiri): only while the school has it on (Settings › school › Attendance)
          id: 'people-attendance',
          label: 'Attendance',
          icon: ClipboardList,
          href: '/people/attendance',
          permission: { action: 'view', resource: 'staff' },
          requiresActiveSchool: true,
          requiresSchoolFeature: 'staffAttendance',
        },
        // HR Admin nav intentionally omitted — HR administration (payroll,
        // reviews, contracts) is out of scope for V1 and ships in a later
        // release. Don't surface a non-shippable placeholder in the nav.
      ],
    },
    {
      // Who can sign in, and what each school role can do — moved here from Settings (#711 PR-5).
      id: 'access',
      label: 'Access',
      items: [
        {
          id: 'users-access',
          label: 'Users & access',
          icon: UserCheck,
          href: '/people/access',
          tenantRoles: ['TenantAdmin'],
        },
        {
          id: 'rbac-security',
          label: 'Roles & permissions',
          icon: ShieldUser,
          href: '/people/roles',
          tenantRoles: ['TenantAdmin'],
        },
      ],
    },
  ],
}

// ============================================================================
// ANALYTICS MODULE - Tenant adoption insights, dashboards, exports
// ============================================================================

const analyticsModule: ModuleConfig = {
  id: 'analytics',
  title: 'Analytics',
  icon: BarChart3,
  backTo: { path: '/home', label: 'Back to Home' },
  groups: [
    {
      id: 'main',
      items: [
        {
          id: 'analytics-overview',
          label: 'Overview',
          icon: GalleryVerticalEnd,
          href: '/analytics',
          permission: { action: 'view', resource: 'analytics' },
        },
        {
          id: 'analytics-dashboard',
          label: 'Adoption Dashboard',
          icon: BarChart3,
          href: '/analytics/dashboard',
          permission: { action: 'view', resource: 'analytics' },
        },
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
  backTo: { path: '/home', label: 'Back to Home' },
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
  backTo: { path: '/home', label: 'Back to Home' },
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
  backTo: { path: '/home', label: 'Back to Home' },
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
  analytics: analyticsModule,
  'student-portal': studentPortalModule,
  'parent-portal': parentPortalModule,
  schools: schoolsModule,
  calendar: calendarModule,
}


// ============================================================================
// ACCOUNT SHEET - the phone's account sheet (#760, phone spec §6.6) shows the
// setup and settings items above, regrouped by module. It adds no link of its
// own: each row names an item of a module group by id, with the sheet's icon.
// ============================================================================

export type AccountSheetGroupId = 'school-setup' | 'finance-setup' | 'people-setup' | 'you'

interface AccountSheetSource {
  /** The crayon of the group's icon chips. */
  tone: CrayonHue
  module: SidebarModule
  group: string
  /** Item ids of that group, in the sheet's order, each with the sheet's icon. */
  rows: [itemId: string, icon: LucideIcon][]
}

const ACCOUNT_SHEET_SOURCES: Record<AccountSheetGroupId, AccountSheetSource> = {
  'school-setup': {
    tone: 'violet',
    module: 'academics',
    group: 'setup',
    rows: [['academics-year', Calendar], ['academics-periods', Clock], ['school-grades', Presentation], ['school-rooms', LayoutGrid]],
  },
  'finance-setup': { tone: 'gold', module: 'finance', group: 'configuration', rows: [['fee-structures', Coins], ['discount-rules', ReceiptText]] },
  'people-setup': { tone: 'orange', module: 'people', group: 'access', rows: [['users-access', Shield], ['rbac-security', UserCheck]] },
  you: { tone: 'teal', module: 'settings', group: 'you', rows: [['my-account', User], ['security', Shield], ['preferences', Bell]] },
}

/** School leads set the school up; an accountant sets up fees; everyone else sees their own settings. */
const ACCOUNT_SHEET_GROUPS: Record<PhonePersona, AccountSheetGroupId[]> = {
  admin: ['school-setup', 'finance-setup', 'people-setup'],
  principal: ['school-setup', 'finance-setup', 'people-setup'],
  accountant: ['finance-setup', 'you'],
  teacher: ['you'],
}

export function accountSheetTone(group: string): CrayonHue {
  return ACCOUNT_SHEET_SOURCES[group as AccountSheetGroupId]?.tone ?? 'teal'
}

/**
 * The account sheet's groups for a phone persona, before the sidebar's own
 * ABAC filter (useSecureNavGroups) drops what the person may not open. A
 * person with no phone persona sees "You".
 */
export function accountSheetGroups(persona: PhonePersona | null): NavItemGroup[] {
  return (persona ? ACCOUNT_SHEET_GROUPS[persona] : (['you'] as const)).map((id) => {
    const source = ACCOUNT_SHEET_SOURCES[id]
    const items = SIDEBAR_MODULES[source.module].groups.find((g) => g.id === source.group)?.items ?? []
    return {
      id,
      items: source.rows.flatMap(([itemId, icon]) => {
        const item = items.find((i) => i.id === itemId)
        return item ? [{ ...item, icon }] : []
      }),
    }
  })
}

/**
 * Get module config by ID
 */
export function getModuleConfig(moduleId: SidebarModule): ModuleConfig {
  return SIDEBAR_MODULES[moduleId]
}

/**
 * Get the appropriate home module based on user role category.
 * This enables role-based navigation where different user types
 * see different sidebar items on the home page.
 * 
 * @param roleCategory - The user's role category in their active school
 * @returns The module ID for the appropriate home experience
 */
export function getHomeModuleForRole(roleCategory: RoleCategory | null): SidebarModule {
  switch (roleCategory) {
    case 'student':
      return 'home-student'
    case 'parent':
      return 'home-parent'
    case 'administrator':
    case 'educator':
    default:
      return 'home'
  }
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
  if (pathname.startsWith('/analytics')) return 'analytics'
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
