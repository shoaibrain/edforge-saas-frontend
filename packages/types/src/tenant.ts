/**
 * Tenant and School Types
 * Multi-tenant configuration for EdForge EMIS
 */

/**
 * Tenant archetype — umbrella operational pattern that drives regional + policy defaults.
 * Write-once at provisioning (immutable per backend field-governance).
 * V1 runtime-valid: 'PABSON' | 'GENERIC'. The rest are reserved for future archetypes.
 */
export type TenantArchetype =
  | 'PABSON'
  | 'GENERIC'
  | 'CBSE_IN'
  | 'NAIS_US'
  | 'GEMS_UAE'

/**
 * Represents a tenant (district/organization) in the multi-tenant system
 */
export interface Tenant {
  id: string
  name: string
  subdomain: string
  /** Archetype — immutable, set at provisioning. May be absent on legacy tenants. */
  archetype?: TenantArchetype
  /** ISO-3166 alpha-3 country code (e.g. NPL, USA). Immutable, set at provisioning. */
  country?: string
  /** Tier — BASIC | ADVANCED | PREMIUM. */
  tier?: string
  /** Provisioning timestamp (ISO-8601). */
  createdAt?: string
  /** List of school IDs belonging to this tenant */
  schools: string[]
  /** Active school year for this tenant */
  activeSchoolYear: string
  /** Tenant-level feature flags */
  features?: TenantFeatures
  /** Custom branding */
  branding?: TenantBranding
  /** Integration configurations */
  integrations?: TenantIntegrations
}

/**
 * Feature flags that can be enabled/disabled per tenant
 */
export interface TenantFeatures {
  edfiEnabled?: boolean
  googleWorkspaceEnabled?: boolean
  microsoftEnabled?: boolean
  smsNotifications?: boolean
  advancedAnalytics?: boolean
}

/**
 * Custom branding per tenant
 */
export interface TenantBranding {
  logoUrl?: string
  primaryColor?: string
  accentColor?: string
  faviconUrl?: string
}

/**
 * Integration configurations per tenant
 */
export interface TenantIntegrations {
  edfi?: {
    odsUrl: string
    apiVersion: string
    schoolYear: string
  }
  google?: {
    domain: string
    adminEmail: string
  }
  microsoft?: {
    tenantId: string
  }
}

/**
 * Represents a school within a tenant
 */
/** `archived` (#1628 R4B-8): out of every list and switcher, records kept read-only, restorable by an organization admin. */
export type SchoolStatus = 'active' | 'inactive' | 'setup' | 'suspended' | 'closed' | 'archived'

export interface School {
  id: string
  tenantId: string
  name: string
  code: string
  /**
   * External government/EMIS school code (e.g. Nepal IEMIS 8–10 digit code).
   * Required for PABSON tenants (enforced server-side). Format validated by
   * `iemisSchoolCodeSchema` in `@aibrains/shared-types`. Immutable after save.
   */
  emisSchoolCode?: string
  address?: SchoolAddress
  phone?: string
  email?: string
  type?: 'elementary' | 'middle' | 'high' | 'k12' | 'charter' | 'private' | 'vocational' | 'special_education' | 'other'
  status: SchoolStatus
  /** @deprecated Use `status === 'active'` instead */
  isActive: boolean
  calendarSystem?: 'gregorian' | 'bikram_sambat'
  currentAcademicYearId?: string
  /**
   * Catalog of grade levels this school is configured to offer. Codes are from
   * the immutable global catalog (`GRADE_LEVEL_OPTIONS` in `@aibrains/shared-types`).
   * Managed via `PATCH /schools/{id}/grade-levels` (Phase 1 of the Saraswati
   * grade-levels unblock). The backend backfills legacy rows from `gradeRange`
   * at read time, so this field is always populated for schools created
   * before Phase 1 too.
   */
  enabledGradeLevels?: string[]
}

/**
 * School address structure
 */
export interface SchoolAddress {
  street1: string
  street2?: string
  city: string
  state: string
  postalCode: string
  country: string
  wardNumber?: string
  municipality?: string
  district?: string
  province?: string
  region?: string
  zipCode?: string
  [key: string]: string | undefined
}

/**
 * School year configuration
 */
export interface SchoolYear {
  id: string
  name: string // e.g., "2024-2025"
  startDate: string
  endDate: string
  isCurrent: boolean
  terms?: Term[]
}

/**
 * Academic term within a school year
 */
export interface Term {
  id: string
  name: string // e.g., "Fall Semester", "Q1"
  startDate: string
  endDate: string
  type: 'semester' | 'trimester' | 'quarter' | 'custom'
}

// ============================================================================
// WORKSPACE SETTINGS (Tenant-Level Configuration)
// ============================================================================

/**
 * Tenant-level workspace settings that apply organization-wide
 * Schools can override these settings at the school level
 */
export interface WorkspaceSettings {
  tenantId: string
  /** Regional settings */
  regional: {
    defaultTimezone: string
    defaultLocale: string
    defaultDateFormat: 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD'
    defaultTimeFormat: '12h' | '24h'
    defaultWeekStartsOn: 'sunday' | 'monday'
    defaultCurrency: string
    defaultCalendarSystem: 'gregorian' | 'bikram_sambat'
    enableDualDateDisplay: boolean
    defaultNumberFormat: 'south_asian' | 'international'
  }
  /** Organization branding */
  branding: {
    organizationName: string
    logoUrl?: string
    primaryColor?: string
    accentColor?: string
  }
  /** Policy defaults */
  policies: {
    defaultAttendancePolicy: 'daily' | 'period' | 'both'
  }
  /** Only on GET /tenants/my/settings: the tenant is tagged internal on the server. */
  isInternalTenant?: boolean
  /** Lock status - prevents changes when academic year is active */
  isLocked: boolean
  lockReason?: string
  /**
   * Which (school, active-academic-year) pairs are currently holding the
   * workspace in a locked state. Populated by the backend when `isLocked`
   * is `true`; empty/omitted otherwise. Multi-school tenants use this to
   * tell the admin precisely which year on which school must close before
   * data-integrity-critical regional fields unlock.
   */
  lockHolders?: Array<{
    schoolId: string
    schoolName: string
    yearId: string
    yearName: string
    activatedAt?: string
  }>
  /** Timestamp when admin confirmed workspace settings — null if never confirmed */
  workspaceConfirmedAt?: string
  /** Timestamp when admin completed the onboarding flow — null if never completed */
  onboardingCompletedAt?: string
  createdAt: string
  updatedAt: string
}

// ============================================================================
// SCHOOL CONFIGURATION
// ============================================================================

/**
 * Operating hours for a school on a specific day
 */
export interface OperatingHours {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = Sunday
  isOpen: boolean
  openTime?: string  // e.g., "08:00"
  closeTime?: string // e.g., "15:30"
}

/**
 * School-specific configuration that can override workspace defaults
 */
export interface SchoolConfiguration {
  schoolId: string
  /**
   * The school's own hours (the API's flat shape): what a school-wide bell is
   * checked against, and the period length the shift form offers. A shift (a
   * bell with grades and its own hours) is checked against those instead.
   */
  startTime?: string
  endTime?: string
  periodDuration?: number
  schoolDays?: number[]
  attendancePolicy?: string
  /** Identity */
  identity: {
    displayName: string
    shortCode: string
    schoolType: 'elementary' | 'middle' | 'high' | 'k12' | 'other'
    logoUrl?: string
    website?: string
  }
  /** Location & Contact */
  location: {
    address: SchoolAddress
    phone?: string
    email?: string
    fax?: string
  }
  /** Operations */
  operations: {
    operatingHours: OperatingHours[]
    gradeLevels: string[] // e.g., ["K", "1", "2"] or ["9", "10", "11", "12"]
    capacity?: number
  }
  /** Academic settings */
  academic: {
    gradingScale?: 'letter' | 'percentage' | 'points' | 'custom'
    customGradingScale?: {
      grades: { letter: string; minPercentage: number; maxPercentage: number; gpaPoints: number }[]
    }
    reportCardFormat?: 'standard' | 'narrative' | 'standards-based'
    termStructure?: 'semester' | 'trimester' | 'quarter' | 'custom'
  }
  /** Attendance settings */
  attendance: {
    attendanceRequired?: boolean
    policy?: 'daily' | 'period' | 'both'
    tardyThresholdMinutes?: number
    excusedAbsenceTypes?: string[]
    unexcusedAbsenceTypes?: string[]
  }
  /** Whether this configuration inherits from workspace or is customized */
  inheritsFromWorkspace: boolean
  createdAt: string
  updatedAt: string
}

// ============================================================================
// DEPARTMENTS
// ============================================================================

/**
 * Department scope determines visibility and resource management
 */
export type DepartmentScope = 'tenant' | 'school'

/**
 * Department entity supporting both tenant-level and school-level departments
 */
export interface Department {
  id: string
  tenantId: string
  /** Scope determines if department is shared across all schools or school-specific */
  scope: DepartmentScope
  /** Only set if scope is 'school' */
  schoolId?: string
  /** Department details */
  name: string
  code: string
  description?: string
  /** Head of department (user ID) */
  headId?: string
  headName?: string
  /** Hierarchical structure support */
  parentDepartmentId?: string
  /** Status */
  isActive: boolean
  /** Budget information (optional) */
  budget?: {
    fiscalYear: string
    allocatedAmount: number
    spentAmount: number
    currency: string
  }
  createdAt: string
  updatedAt: string
}

/**
 * Create department request
 */
export interface CreateDepartmentDto {
  name: string
  code: string
  scope: DepartmentScope
  schoolId?: string
  description?: string
  headId?: string
  parentDepartmentId?: string
}

/**
 * Update department request
 */
export interface UpdateDepartmentDto {
  name?: string
  code?: string
  description?: string
  headId?: string
  parentDepartmentId?: string
  isActive?: boolean
}

// ============================================================================
// ACADEMIC YEARS (Enhanced)
// ============================================================================

/**
 * Academic year status with strict lifecycle transitions
 */
export type AcademicYearStatus = 'planning' | 'active' | 'completed'

/**
 * Enhanced academic year with school association and status management.
 *
 * `status` and `isCurrent` are orthogonal:
 *   - `status` describes the lifecycle stage (planning / active / completed).
 *   - `isCurrent` designates the ONE academic year that anchors all downstream
 *     reads (`GET /academic-years/current`, dashboards, attendance, grades).
 * A school MAY temporarily have `status='active'` with `isCurrent=false`
 * during a transition; the school-academic-years UI surfaces this state as
 * a drift warning so an operator can use "Set as Current" to recover.
 */
export interface AcademicYear {
  id: string
  tenantId: string
  schoolId: string
  schoolName?: string
  /** Display name e.g., "2024-2025" */
  name: string
  /** Temporal boundaries */
  startDate: string
  endDate: string
  /** BS date equivalents (YYYY/MM/DD format, present when calendarSystem is bikram_sambat) */
  startDateBS?: string
  endDateBS?: string
  /** Current status */
  status: AcademicYearStatus
  /**
   * Whether this AY is designated as the "current" year for the school.
   * Independent of `status` — Sprint 1+2 of academic-year-current-flag-bug.
   * Exactly one AY per school should have this set at any time.
   */
  isCurrent: boolean
  /** Terms/grading periods within this academic year */
  terms: Term[]
  /** Lock flag - active/completed years have certain fields locked */
  isLocked: boolean
  /** When the year was activated (status changed to 'active') */
  activatedAt?: string
  /** When the year was completed */
  completedAt?: string
  createdAt: string
  updatedAt: string
}

/**
 * Create academic year request
 */
export interface CreateAcademicYearDto {
  schoolId: string
  name: string
  startDate: string
  endDate: string
  /** BS start date in YYYY/MM/DD format */
  startDateBS?: string
  /** BS end date in YYYY/MM/DD format */
  endDateBS?: string
  terms?: Omit<Term, 'id'>[]
}

/**
 * Update academic year request
 * Note: startDate/endDate cannot be changed once status is 'active'
 */
export interface UpdateAcademicYearDto {
  name?: string
  startDate?: string
  endDate?: string
  terms?: Term[]
}

/**
 * Status transition request with validation
 */
export interface UpdateAcademicYearStatusDto {
  status: AcademicYearStatus
  /** Required confirmation for irreversible transitions */
  confirmTransition?: boolean
}

// ============================================================================
// RBAC / ACCESS MANAGEMENT TYPES
// ============================================================================

/**
 * Role template provided by EdForge system
 */
export interface SystemRole {
  id: string
  name: string
  description: string
  category: 'administrator' | 'educator' | 'staff' | 'student' | 'parent'
  permissions: RolePermission[]
  isSystemRole: true
}

/**
 * Custom role created by tenant
 */
export interface CustomRole {
  id: string
  tenantId: string
  name: string
  description: string
  baseRoleId?: string // If based on a system role template
  permissions: RolePermission[]
  isSystemRole: false
  createdAt: string
  updatedAt: string
  createdBy: string
}

/**
 * Permission entry for a role
 */
export interface RolePermission {
  resource: string
  actions: ('view' | 'create' | 'edit' | 'delete' | 'manage' | 'approve' | 'send' | 'export')[]
}

/**
 * User role assignment to a school
 */
export interface UserRoleAssignment {
  id: string
  userId: string
  userName: string
  userEmail: string
  schoolId: string
  schoolName: string
  roleId: string
  roleName: string
  isCustomRole: boolean
  assignedAt: string
  assignedBy: string
}

/**
 * Access audit log entry
 */
export interface AccessAuditEntry {
  id: string
  timestamp: string
  userId: string
  userName: string
  action: 'role_assigned' | 'role_removed' | 'permission_changed' | 'custom_role_created'
  targetUserId?: string
  targetUserName?: string
  details: Record<string, unknown>
}
