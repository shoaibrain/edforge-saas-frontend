/**
 * Tenant Service
 * 
 * API client for tenant-related operations.
 * Communicates with the Tenant API backend.
 */

import { apiGet, apiPost, apiPut, apiDelete, apiPatch } from '../lib/api'
import type { ExtraConfig } from '@edforge/api-client'
import type {
  Tenant,
  School,
  WorkspaceSettings,
  SchoolConfiguration,
  Department,
  AcademicYear,
} from '@edforge/types'
import type { SchoolAssignment } from '@edforge/auth'
import type {
  CreateSchoolDto,
  SchoolPurgeResponseDto,
  UpdateSchoolDto,
  UpdateSchoolGradeLevelsDto,
  CreateDepartmentDto,
  UpdateDepartmentDto,
  CreateAcademicYearDto,
  UpdateAcademicYearDto,
  UpdateAcademicYearStatusDto,
  RolloverAcademicYearDto,
  RolloverAcademicYearResponseDto,
  UserPermissionsResponseDto,
  HolidaySeedResponse,
} from '@aibrains/shared-types'

// Local types removed - imported from @edforge/types and @aibrains/shared-types

// ============================================================================
// TYPES
// ============================================================================

export interface UserProfile {
  id: string
  email: string
  name?: string
  firstName?: string
  lastName?: string
  displayName?: string
  tenantId: string
  tenantName: string
  globalRole: 'TenantAdmin' | 'StandardUser'
  assignments: SchoolAssignment[]
  defaultSchoolId?: string
  createdAt: string
  updatedAt: string
}

// REMOVED LOCAL CreateSchoolRequest/UpdateSchoolRequest in favor of shared types


// ============================================================================
// USER API
// ============================================================================

/**
 * Get the current authenticated user's profile
 * Includes tenant info and school assignments
 */
export async function getCurrentUser(): Promise<UserProfile> {
  return apiGet<UserProfile>('/users/me')
}

/**
 * What the signed-in user may do at each school, as the server decides it:
 * every role held there with its per-user overrides applied, expired roles left out.
 */
export async function getMyPermissions(): Promise<UserPermissionsResponseDto> {
  return apiGet<UserPermissionsResponseDto>('/users/me/permissions')
}

/**
 * Get user's school assignments
 */
export async function getUserAssignments(userId: string): Promise<SchoolAssignment[]> {
  return apiGet<SchoolAssignment[]>(`/users/${userId}/assignments`)
}

// ============================================================================
// TENANT API
// ============================================================================

/**
 * Get tenant by ID
 */
export async function getTenant(tenantId: string): Promise<Tenant> {
  return apiGet<Tenant>(`/tenants/${tenantId}`)
}

/**
 * Update tenant settings
 */
export async function updateTenant(tenantId: string, data: Partial<Tenant>): Promise<Tenant> {
  return apiPatch<Tenant, Partial<Tenant>>(`/tenants/${tenantId}`, data)
}

// ============================================================================
// SCHOOL API
// ============================================================================

/** A school as the shell reads it, with the fields the profile shows beyond `School`. */
export type SchoolRecord = School & {
  shortName?: string
  website?: string
  localEducationAgencyId?: string | null
  /** The address exactly as the server sent it, so an edit can send it back whole. */
  rawAddress?: Record<string, unknown> | null
  /** `/schools/{id}/logo?v={version}` when the school has an uploaded logo (#1628 R4B-7). */
  logoUrl?: string
}

// Helper to map API school format to Frontend School interface
function mapApiSchool(apiSchool: any, tenantId?: string): SchoolRecord {
  return {
    shortName: apiSchool.shortName,
    website: apiSchool.website,
    emisSchoolCode: apiSchool.emisSchoolCode,
    localEducationAgencyId: apiSchool.localEducationAgencyId ?? null,
    rawAddress: apiSchool.address ?? null,
    // Only a versioned logo URL: it is the one the API serves and caches (R4B-7).
    ...(apiSchool.logoVersion && typeof apiSchool.logoUrl === 'string' ? { logoUrl: apiSchool.logoUrl } : {}),
    id: apiSchool.schoolId || apiSchool.id,
    tenantId: apiSchool.tenantId || tenantId || '',
    name: apiSchool.name,
    code: apiSchool.schoolCode || apiSchool.code,
    type: apiSchool.schoolType || apiSchool.type,
    status: apiSchool.status || 'setup',
    isActive: apiSchool.status === 'active',
    address: apiSchool.address ? {
      street1: apiSchool.address.street1,
      street2: apiSchool.address.street2,
      city: apiSchool.address.city,
      state: apiSchool.address.state,
      postalCode: apiSchool.address.zipCode || apiSchool.address.postalCode,
      country: apiSchool.address.country,
      wardNumber: apiSchool.address.wardNumber,
      municipality: apiSchool.address.municipality,
      district: apiSchool.address.district,
      province: apiSchool.address.province,
    } : undefined,
    phone: apiSchool.phone,
    email: apiSchool.email,
    calendarSystem: apiSchool.calendarSystem,
    currentAcademicYearId: apiSchool.currentAcademicYearId,
    enabledGradeLevels: Array.isArray(apiSchool.enabledGradeLevels)
      ? apiSchool.enabledGradeLevels.map((v: unknown) => String(v))
      : undefined,
  }
}

interface SchoolResponse {
  items: any[]
  hasMore: boolean
  lastEvaluatedKey?: string
}

export interface SchoolListResponse {
  items: School[]
  hasMore: boolean
  lastEvaluatedKey?: string
}

/**
 * Get all schools for a tenant
 */
export async function getSchools(tenantId: string): Promise<SchoolRecord[]> {
  const response = await apiGet<SchoolResponse>(`/schools`, { tenantId })
  // The API returns DynamoDB sort-key (UUID) order — sort by name so
  // "first school" fallbacks and the switcher list are deterministic.
  return (response.items || [])
    .map(item => mapApiSchool(item, tenantId))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Get paginated schools for a tenant
 */
export async function getSchoolsPaginated(
  tenantId: string, 
  params: { limit?: number; cursor?: string } = {}
): Promise<SchoolListResponse> {
  const queryParams: Record<string, string> = { tenantId }
  if (params.limit) queryParams.limit = String(params.limit)
  if (params.cursor) queryParams.cursor = params.cursor
  
  const response = await apiGet<SchoolResponse>(`/schools`, queryParams)
  
  // Handle case where response might not have expected shape
  if (!response || typeof response !== 'object') {
    return { items: [], hasMore: false, lastEvaluatedKey: undefined }
  }
  
  return {
    items: Array.isArray(response.items) 
      ? response.items.map(item => mapApiSchool(item, tenantId)) 
      : [],
    hasMore: response.hasMore ?? false,
    lastEvaluatedKey: response.lastEvaluatedKey,
  }
}

/**
 * Get a single school by ID
 */
export async function getSchool(schoolId: string): Promise<SchoolRecord> {
  const data = await apiGet<any>(`/schools/${schoolId}`)
  return mapApiSchool(data)
}

/**
 * Create a new school
 */
export async function createSchool(data: CreateSchoolDto): Promise<School> {
  return apiPost<School, CreateSchoolDto>('/schools', data)
}

/**
 * Update a school
 * PATCH /schools/{schoolId} - per FRONTEND_INTEGRATION_GUIDE.md
 */
export async function updateSchool(schoolId: string, data: UpdateSchoolDto): Promise<School> {
  return apiPatch<School, UpdateSchoolDto>(`/schools/${schoolId}`, data)
}

/**
 * Transition school status via the state machine endpoint
 * PATCH /schools/{schoolId}/status
 */
export async function transitionSchoolStatus(schoolId: string, status: string): Promise<School> {
  const data = await apiPatch<any>(`/schools/${schoolId}/status`, { status })
  return mapApiSchool(data)
}

/**
 * Update a school's enabled grade levels (P2 of the Saraswati grade-levels unblock).
 * PATCH /schools/{schoolId}/grade-levels
 *
 * Requires `gradelevels:edit` ABAC permission server-side. The set of valid
 * codes is the immutable global catalog (`GRADE_LEVEL_OPTIONS` in
 * `@aibrains/shared-types`); the backend rejects unknown codes with 400.
 */
export async function patchSchoolGradeLevels(
  schoolId: string,
  data: UpdateSchoolGradeLevelsDto
): Promise<School> {
  const result = await apiPatch<any, UpdateSchoolGradeLevelsDto>(
    `/schools/${schoolId}/grade-levels`,
    data
  )
  return mapApiSchool(result)
}

// ============================================================================
// S0.6 / S0.7 — Archetype-aware activation requirements
// ============================================================================

/**
 * Per-requirement check returned by GET /schools/:id/activation-requirements.
 * Mirrors the `ActivationRequirementCheck` type exported by `@aibrains/shared-types`
 * — duplicated here as a local type so the frontend isn't forced to import
 * runtime symbols from the backend-shaped package.
 */
export interface ActivationRequirementCheck {
  key: string
  label: string
  required: number
  current: number
  met: boolean
}

export interface ActivationRequirementsResponse {
  archetype: string
  requirements: ActivationRequirementCheck[]
  canActivate: boolean
}

/**
 * GET /schools/:schoolId/activation-requirements
 *
 * Returns the same checklist the backend enforces in the `setup → active`
 * transition. Consumed by the school-detail page's setup checklist so the
 * UI cannot disagree with what the backend would accept.
 */
export async function getActivationRequirements(
  schoolId: string,
): Promise<ActivationRequirementsResponse> {
  return apiGet<ActivationRequirementsResponse>(
    `/schools/${schoolId}/activation-requirements`,
  )
}

/**
 * Delete a school
 * - Setup schools: permanently removed (hard-delete)
 * - Active/suspended schools: transitioned to inactive (soft-delete)
 */
export async function deleteSchool(schoolId: string): Promise<void> {
  return apiDelete<void>(`/schools/${schoolId}`)
}

/**
 * What deleting a school still setting up would remove (#1628 R4B-8): a dry
 * run, so the counts are shown before anything is removed. 409
 * `SCHOOL_PURGE_REQUIRES_SETUP` for a school past set-up.
 */
export async function previewSchoolDelete(schoolId: string): Promise<SchoolPurgeResponseDto> {
  return apiDelete<SchoolPurgeResponseDto>(`/schools/${schoolId}?dryRun=true`)
}

/** Remove a school still setting up, after its dry-run counts were shown. */
export async function purgeSchool(schoolId: string): Promise<SchoolPurgeResponseDto> {
  return apiDelete<SchoolPurgeResponseDto>(`/schools/${schoolId}?dryRun=false`)
}

/** The organization's archived schools (#1628 R4B-8); `GET /schools` leaves them out by default. */
export async function getArchivedSchools(tenantId: string): Promise<SchoolRecord[]> {
  const response = await apiGet<SchoolResponse>(`/schools`, { tenantId, status: 'archived' })
  return (response.items || []).map((item) => mapApiSchool(item, tenantId)).sort((a, b) => a.name.localeCompare(b.name))
}

// ============================================================================
// WORKSPACE SETTINGS API
// ============================================================================

/**
 * Get workspace settings for a tenant
 * GET /tenants/{tenantId}/settings
 */
export async function getWorkspaceSettings(tenantId: string): Promise<WorkspaceSettings> {
  return apiGet<WorkspaceSettings>(`/tenants/${tenantId}/settings`)
}

/**
 * Get workspace settings for the current user's tenant (any authenticated
 * user — the admin endpoint above requires TenantAdmin). Used to resolve
 * regional display settings (currency, calendar, locale) for non-admins.
 * GET /tenants/my/settings
 */
export async function getMyWorkspaceSettings(): Promise<WorkspaceSettings> {
  return apiGet<WorkspaceSettings>('/tenants/my/settings')
}

/**
 * Update workspace settings
 * PATCH /tenants/{tenantId}/settings
 */
export async function updateWorkspaceSettings(
  tenantId: string,
  data: Partial<WorkspaceSettings>
): Promise<WorkspaceSettings> {
  return apiPatch<WorkspaceSettings, Partial<WorkspaceSettings>>(
    `/tenants/${tenantId}/settings`,
    data
  )
}

/**
 * Confirm workspace settings
 * PATCH /tenants/{tenantId}/settings/confirm
 */
export async function confirmWorkspaceSettings(
  tenantId: string
): Promise<{ confirmed: true; workspaceConfirmedAt: string }> {
  return apiPatch<{ confirmed: true; workspaceConfirmedAt: string }>(
    `/tenants/${tenantId}/settings/confirm`,
    {}
  )
}

/**
 * Complete onboarding flow
 * POST /tenants/{tenantId}/onboarding/complete
 */
export async function completeOnboarding(
  tenantId: string
): Promise<{ completed: true; onboardingCompletedAt: string }> {
  return apiPost<{ completed: true; onboardingCompletedAt: string }>(
    `/tenants/${tenantId}/onboarding/complete`,
    {}
  )
}

// ============================================================================
// SCHOOL CONFIGURATION API
// ============================================================================

/**
 * Get school configuration
 * GET /schools/{schoolId}/configuration
 */
export async function getSchoolConfiguration(schoolId: string): Promise<SchoolConfiguration> {
  return apiGet<SchoolConfiguration>(`/schools/${schoolId}/configuration`)
}

/**
 * Update school configuration
 * PATCH /schools/{schoolId}/configuration
 */
export async function updateSchoolConfiguration(
  schoolId: string,
  data: Partial<SchoolConfiguration>
): Promise<SchoolConfiguration> {
  return apiPatch<SchoolConfiguration, Partial<SchoolConfiguration>>(
    `/schools/${schoolId}/configuration`,
    data
  )
}

// ============================================================================
// Helper to map API department format to Frontend Department interface
function mapApiDepartment(apiDept: any, tenantId?: string): Department {
  return {
    id: apiDept.departmentId || apiDept.id,
    tenantId: apiDept.tenantId || tenantId || 'unknown',
    scope: apiDept.scope || 'school',
    schoolId: apiDept.schoolId,
    name: apiDept.name,
    code: apiDept.code,
    description: apiDept.description,
    headId: apiDept.headId,
    headName: apiDept.headName,
    parentDepartmentId: apiDept.parentDepartmentId,
    isActive: apiDept.isActive !== undefined ? apiDept.isActive : true,
    budget: apiDept.budget,
    createdAt: apiDept.createdAt || new Date().toISOString(),
    updatedAt: apiDept.updatedAt || new Date().toISOString(),
  }
}

// Helper to map API academic year format to Frontend AcademicYear interface.
//
// Sprint 2 / Ticket 2.1 — `isCurrent` is now passed through explicitly.
// Previously this mapper discarded the field entirely (a stale "Map isCurrent
// to isLocked" comment claimed it mapped to a different concept, but didn't).
// `isLocked` and `isCurrent` are independent: lock follows the lifecycle
// stage, current designates which AY anchors `/academic-years/current`.
export function mapApiAcademicYear(apiYear: any, schoolId?: string, tenantId?: string): AcademicYear {
  return {
    // API returns 'yearId', fallback to 'academicYearId' or 'id' for compatibility
    id: apiYear.yearId || apiYear.academicYearId || apiYear.id,
    tenantId: apiYear.tenantId || tenantId || '',
    schoolId: apiYear.schoolId || schoolId || '',
    schoolName: apiYear.schoolName,
    name: apiYear.name,
    startDate: apiYear.startDate,
    endDate: apiYear.endDate,
    startDateBS: apiYear.startDateBS,
    endDateBS: apiYear.endDateBS,
    status: apiYear.status,
    // Defensive default: legacy rows or partial payloads should not be assumed
    // current. Operators must explicitly set-current via the new UI.
    isCurrent: apiYear.isCurrent === true,
    // Lock follows the lifecycle stage. Active/completed AYs can't have
    // their dates edited; planning AYs are mutable.
    isLocked: apiYear.isLocked ?? (apiYear.status === 'active' || apiYear.status === 'completed'),
    terms: apiYear.terms || [],
    activatedAt: apiYear.activatedAt,
    completedAt: apiYear.completedAt,
    createdAt: apiYear.createdAt || new Date().toISOString(),
    updatedAt: apiYear.updatedAt || new Date().toISOString(),
  }
}

// ============================================================================
// DEPARTMENT API
// ============================================================================

interface DepartmentResponse {
  items: any[]
  hasMore: boolean
}

/**
 * Get all departments for a school (includes both tenant-scoped and school-scoped)
 * GET /schools/{schoolId}/departments
 */
export async function getDepartments(schoolId: string): Promise<Department[]> {
  const response = await apiGet<DepartmentResponse>(`/schools/${schoolId}/departments`)
  return (response.items || []).map(item => mapApiDepartment(item))
}

/**
 * Get a single department by ID
 * GET /schools/{schoolId}/departments/{departmentId}
 */
export async function getDepartment(schoolId: string, departmentId: string): Promise<Department> {
  const data = await apiGet<any>(`/schools/${schoolId}/departments/${departmentId}`)
  return mapApiDepartment(data)
}

/**
 * Create a new department
 * POST /schools/{schoolId}/departments
 */
export async function createDepartment(
  schoolId: string,
  data: CreateDepartmentDto,
  config?: ExtraConfig
): Promise<Department> {
  const result = await apiPost<any, CreateDepartmentDto>(
    `/schools/${schoolId}/departments`,
    data,
    config
  )
  return mapApiDepartment(result)
}

/**
 * Update a department
 * PATCH /schools/{schoolId}/departments/{departmentId}
 */
export async function updateDepartment(
  schoolId: string,
  departmentId: string,
  data: UpdateDepartmentDto,
  config?: ExtraConfig
): Promise<Department> {
  const result = await apiPatch<any, UpdateDepartmentDto>(
    `/schools/${schoolId}/departments/${departmentId}`,
    data,
    config
  )
  return mapApiDepartment(result)
}

/**
 * Delete a department
 * DELETE /schools/{schoolId}/departments/{departmentId}
 */
export async function deleteDepartment(schoolId: string, departmentId: string, config?: ExtraConfig): Promise<void> {
  return apiDelete<void>(`/schools/${schoolId}/departments/${departmentId}`, config)
}

// ============================================================================
// ACADEMIC YEAR API
// ============================================================================

interface AcademicYearResponse {
  items: any[]
  hasMore: boolean
}

/**
 * Get all academic years for a school
 * GET /schools/{schoolId}/academic-years
 */
export async function getAcademicYears(schoolId: string): Promise<AcademicYear[]> {
  const response = await apiGet<AcademicYearResponse>(`/schools/${schoolId}/academic-years`)
  return (response.items || []).map(item => mapApiAcademicYear(item, schoolId))
}

/**
 * Get a single academic year by ID
 * GET /schools/{schoolId}/academic-years/{academicYearId}
 */
export async function getAcademicYear(
  schoolId: string,
  academicYearId: string
): Promise<AcademicYear> {
  const data = await apiGet<any>(`/schools/${schoolId}/academic-years/${academicYearId}`)
  return mapApiAcademicYear(data, schoolId)
}

/**
 * Create a new academic year
 * POST /schools/{schoolId}/academic-years
 */
export async function createAcademicYear(
  schoolId: string,
  data: CreateAcademicYearDto
): Promise<AcademicYear & { alreadyExisted?: boolean }> {
  const result = await apiPost<any, CreateAcademicYearDto>(
    `/schools/${schoolId}/academic-years`,
    data
  )
  // The server returns the matching year instead of a second one when this setup ran before (#1723).
  return { ...mapApiAcademicYear(result, schoolId), ...(result?.alreadyExisted === true && { alreadyExisted: true }) }
}

/**
 * Update an academic year. The API defines only GET and PUT on this path.
 * PUT /schools/{schoolId}/academic-years/{academicYearId}
 */
export async function updateAcademicYear(
  schoolId: string,
  academicYearId: string,
  data: UpdateAcademicYearDto
): Promise<AcademicYear> {
  const result = await apiPut<any, UpdateAcademicYearDto>(
    `/schools/${schoolId}/academic-years/${academicYearId}`,
    data
  )
  return mapApiAcademicYear(result, schoolId)
}

/**
 * Update academic year status (planning → active → completed)
 * PUT /schools/{schoolId}/academic-years/{yearId}/status
 * Note: Backend API spec uses PUT method for status updates
 */
export async function updateAcademicYearStatus(
  schoolId: string,
  academicYearId: string,
  data: UpdateAcademicYearStatusDto,
  config?: ExtraConfig
): Promise<AcademicYear> {
  const result = await apiPut<any, UpdateAcademicYearStatusDto>(
    `/schools/${schoolId}/academic-years/${academicYearId}/status`,
    data,
    config
  )
  return mapApiAcademicYear(result, schoolId)
}

/**
 * Designate an academic year as the school's CURRENT year. Flips
 * `isCurrent=true` on the target and `isCurrent=false` on any other
 * AY for the school (single-current invariant).
 *
 * Sprint 2 / Ticket 2.2 (academic-year-current-flag-bug). Backend route
 * is registered in `server/lib/tenant-api-prod.json:2440`. The route
 * has been live since Sprint C3 but the shell had no UI to call it,
 * leaving operators with no way to recover from drifted state.
 *
 * PUT /schools/{schoolId}/academic-years/{yearId}/set-current
 */
export async function setCurrentAcademicYear(
  schoolId: string,
  academicYearId: string,
  config?: ExtraConfig
): Promise<AcademicYear> {
  const result = await apiPut<any>(
    `/schools/${schoolId}/academic-years/${academicYearId}/set-current`,
    undefined,
    config
  )
  return mapApiAcademicYear(result, schoolId)
}

/**
 * Roll a year over into the next one: a dry run previews it, the same call
 * without dryRun creates it (terms, school week and bell schedules carried).
 * POST /schools/{schoolId}/academic-years/{yearId}/rollover
 */
export async function rolloverAcademicYear(
  schoolId: string,
  academicYearId: string,
  data: RolloverAcademicYearDto,
  config?: ExtraConfig
): Promise<RolloverAcademicYearResponseDto> {
  return apiPost<RolloverAcademicYearResponseDto, RolloverAcademicYearDto>(
    `/schools/${schoolId}/academic-years/${academicYearId}/rollover`,
    data,
    config
  )
}

// ============================================================================
// GRADING PERIOD API
// ============================================================================

interface GradingPeriod {
  id: string
  yearId: string
  schoolId: string
  name: string
  shortName?: string
  termType: 'semester' | 'quarter' | 'trimester' | 'year'
  sequence: number
  startDate: string
  endDate: string
  gradesDueDate?: string
  reportCardDate?: string
  /** Sprint S1: term-scoped exam window (auto-syncs exam_window CalendarDate rows server-side). */
  examStartDate?: string
  examEndDate?: string
  isActive: boolean
  /** The term (academic session) this grading period belongs to. */
  academicSessionId?: string
  createdAt: string
  updatedAt: string
}

interface CreateGradingPeriodDto {
  name: string
  shortName?: string
  termType: 'semester' | 'quarter' | 'trimester' | 'year'
  sequence: number
  startDate: string
  endDate: string
  gradesDueDate?: string
  reportCardDate?: string
  /** Sprint S1: exam window inside [startDate, endDate]. Server validates with errorCode EXAM_DATES_OUT_OF_TERM_RANGE. */
  examStartDate?: string
  examEndDate?: string
}

interface UpdateGradingPeriodDto {
  name?: string
  shortName?: string
  startDate?: string
  endDate?: string
  gradesDueDate?: string
  reportCardDate?: string
  isActive?: boolean
  /** Sprint S1: exam window inside the effective [startDate, endDate]; null clears it. */
  examStartDate?: string | null
  examEndDate?: string | null
}

interface GradingPeriodResponse {
  items: any[]
  hasMore: boolean
}

// Helper to map API grading period format to Frontend interface
function mapApiGradingPeriod(apiPeriod: any): GradingPeriod {
  return {
    id: apiPeriod.termId || apiPeriod.id,
    yearId: apiPeriod.yearId,
    schoolId: apiPeriod.schoolId,
    name: apiPeriod.name,
    shortName: apiPeriod.shortName,
    termType: apiPeriod.termType,
    sequence: apiPeriod.sequence,
    startDate: apiPeriod.startDate,
    endDate: apiPeriod.endDate,
    gradesDueDate: apiPeriod.gradesDueDate,
    reportCardDate: apiPeriod.reportCardDate,
    // Sprint S1
    examStartDate: apiPeriod.examStartDate,
    examEndDate: apiPeriod.examEndDate,
    isActive: apiPeriod.isActive ?? true,
    academicSessionId: apiPeriod.academicSessionId,
    createdAt: apiPeriod.createdAt || new Date().toISOString(),
    updatedAt: apiPeriod.updatedAt || new Date().toISOString(),
  }
}

/**
 * The year's live grading periods. GET /schools/{schoolId}/academic-years/{yearId}/grading-periods
 * also returns removed ones (there is no delete; removing sets isActive false), so they are left out.
 */
export async function getGradingPeriods(
  schoolId: string,
  yearId: string
): Promise<GradingPeriod[]> {
  const response = await apiGet<GradingPeriodResponse>(
    `/schools/${schoolId}/academic-years/${yearId}/grading-periods`
  )
  return (response.items || []).filter(item => item.isActive !== false).map(item => mapApiGradingPeriod(item))
}

/**
 * Create a new grading period
 * POST /schools/{schoolId}/academic-years/{yearId}/grading-periods
 */
export async function createGradingPeriod(
  schoolId: string,
  yearId: string,
  data: CreateGradingPeriodDto,
  config?: ExtraConfig
): Promise<GradingPeriod & { alreadyExisted?: boolean }> {
  const result = await apiPost<any, CreateGradingPeriodDto>(
    `/schools/${schoolId}/academic-years/${yearId}/grading-periods`,
    data,
    config
  )
  return { ...mapApiGradingPeriod(result), ...(result?.alreadyExisted === true && { alreadyExisted: true }) }
}

/**
 * Create multiple grading periods at once
 * Calls POST /schools/{schoolId}/academic-years/{yearId}/grading-periods for each period
 */
export async function createGradingPeriods(
  schoolId: string,
  yearId: string,
  periods: CreateGradingPeriodDto[]
): Promise<GradingPeriod[]> {
  const results = await Promise.all(
    periods.map(period => createGradingPeriod(schoolId, yearId, period))
  )
  return results
}

/**
 * Delete a grading period (a guarded soft delete): 204, or 409
 * GRADING_PERIOD_IN_USE while an exam or a gradebook row refers to it, and
 * ACADEMIC_YEAR_CLOSED in a completed or archived year.
 * DELETE /schools/{schoolId}/academic-years/{yearId}/grading-periods/{termId}
 */
export async function deleteGradingPeriod(schoolId: string, yearId: string, termId: string, config?: ExtraConfig): Promise<void> {
  await apiDelete<void>(`/schools/${schoolId}/academic-years/${yearId}/grading-periods/${termId}`, config)
}

/**
 * Sprint S2.1 — non-blocking warning that the server attaches to the
 * create/update GradingPeriod response when the exam window overlaps
 * an existing holiday. Operator may legitimately schedule make-up
 * exams on holidays, so this is advisory not blocking.
 */
export interface HolidayOverlapWarning {
  code: 'EXAM_OVERLAPS_HOLIDAY'
  date: string
  holidayName: string
}

/**
 * GradingPeriod response shape with the optional warnings field that
 * the server attaches when exam dates overlap holidays (S2.1).
 */
export interface GradingPeriodUpdateResult extends GradingPeriod {
  warnings?: HolidayOverlapWarning[]
}

/**
 * Update a grading period (partial fields permitted).
 * PUT /schools/{schoolId}/academic-years/{yearId}/grading-periods/{termId}
 *
 * Sprint S1: setting examStartDate/examEndDate triggers server-side
 * auto-sync of exam_window CalendarDate rows. Server validates with
 * errorCode `EXAM_DATES_OUT_OF_TERM_RANGE` when the window falls outside
 * the effective term range.
 *
 * Sprint S2.1: when the new exam window overlaps holidays already on
 * the calendar, the response carries a `warnings: [...]` array. Callers
 * should surface these as a non-blocking heads-up to the operator.
 */
export async function updateGradingPeriod(
  schoolId: string,
  yearId: string,
  termId: string,
  data: UpdateGradingPeriodDto,
  config?: ExtraConfig
): Promise<GradingPeriodUpdateResult> {
  const result = await apiPut<any, UpdateGradingPeriodDto>(
    `/schools/${schoolId}/academic-years/${yearId}/grading-periods/${termId}`,
    data,
    config
  )
  return {
    ...mapApiGradingPeriod(result),
    // Preserve server's optional warnings field through the mapper.
    warnings: (result as any)?.warnings,
  }
}

// ============================================================================
// HOLIDAYS API
// ============================================================================

export type HolidayType = 'federal' | 'state' | 'school' | 'break' | 'professional_development'

export interface Holiday {
  holidayId: string
  yearId: string
  schoolId: string
  name: string
  date: string
  endDate?: string
  holidayType: HolidayType
  affectsStudents: boolean
  affectsStaff: boolean
  /** Where a seeded holiday came from (the holiday-seeds list and its status). */
  source?: HolidaySource
  createdAt: string
}

export interface HolidaySource {
  seedId: string
  version: string
  status: 'provisional' | 'confirmed'
}

export interface CreateHolidayDto {
  name: string
  date: string
  endDate?: string
  holidayType: HolidayType
  affectsStudents?: boolean
  affectsStaff?: boolean
  source?: HolidaySource
}

interface HolidayListResponse {
  items: Holiday[]
  hasMore: boolean
}

/**
 * Get all holidays for an academic year
 * GET /schools/{schoolId}/academic-years/{yearId}/holidays
 */
export async function getHolidays(
  schoolId: string,
  yearId: string
): Promise<Holiday[]> {
  const response = await apiGet<HolidayListResponse>(
    `/schools/${schoolId}/academic-years/${yearId}/holidays`
  )
  return response.items || []
}

/**
 * Create a new holiday
 * POST /schools/{schoolId}/academic-years/{yearId}/holidays
 */
export async function createHoliday(
  schoolId: string,
  yearId: string,
  data: CreateHolidayDto,
  config?: ExtraConfig
): Promise<Holiday> {
  return apiPost<Holiday, CreateHolidayDto>(
    `/schools/${schoolId}/academic-years/${yearId}/holidays`,
    data,
    config
  )
}

/**
 * Delete a holiday
 * DELETE /schools/{schoolId}/academic-years/{yearId}/holidays/{holidayId}
 */
export async function deleteHoliday(
  schoolId: string,
  yearId: string,
  holidayId: string,
  config?: ExtraConfig
): Promise<void> {
  await apiDelete(`/schools/${schoolId}/academic-years/${yearId}/holidays/${holidayId}`, config)
}

/**
 * The archetype's holiday list for a BS year, in a region when one is given.
 * GET /holiday-seeds?archetype=&region=&year=
 */
export async function getHolidaySeeds(params: { archetype?: string; region?: string; year: number }): Promise<HolidaySeedResponse> {
  return apiGet<HolidaySeedResponse>('/holiday-seeds', params)
}

// ============================================================================
// AUDIT LOG
// ============================================================================

export interface AuditLogEntry {
  auditId: string
  schoolId: string
  targetEntity: string
  targetEntityId: string
  action: string
  changes: { field: string; oldValue: any; newValue: any }[]
  changedBy: string
  changedByName?: string
  changedAt: string
  reason?: string
  severity?: 'normal' | 'high'
}

/**
 * Get audit log for a school
 * GET /schools/{schoolId}/audit-log
 */
export async function getAuditLog(
  schoolId: string,
  options: { limit?: number; startDate?: string; endDate?: string; action?: string } = {}
): Promise<{ items: AuditLogEntry[]; hasMore: boolean }> {
  const params: Record<string, string> = {}
  if (options.limit) params.limit = String(options.limit)
  if (options.startDate) params.startDate = options.startDate
  if (options.endDate) params.endDate = options.endDate
  if (options.action) params.action = options.action
  const query = new URLSearchParams(params).toString()
  return apiGet<{ items: AuditLogEntry[]; hasMore: boolean }>(
    `/schools/${schoolId}/audit-log${query ? `?${query}` : ''}`
  )
}

// ============================================================================
// CONVENIENCE EXPORTS
// ============================================================================

export const tenantService = {
  // User
  getCurrentUser,
  getMyPermissions,
  getUserAssignments,

  // Tenant
  getTenant,
  updateTenant,

  // Workspace Settings
  getWorkspaceSettings,
  getMyWorkspaceSettings,
  updateWorkspaceSettings,
  confirmWorkspaceSettings,
  completeOnboarding,

  // Schools
  getSchools,
  getSchoolsPaginated,
  getSchool,
  createSchool,
  updateSchool,
  transitionSchoolStatus,
  patchSchoolGradeLevels,
  deleteSchool,
  getActivationRequirements, // S0.6/S0.7 — archetype-aware gate readout

  // School Configuration
  getSchoolConfiguration,
  updateSchoolConfiguration,
  previewSchoolDelete,
  purgeSchool,
  getArchivedSchools,

  // Departments
  getDepartments,
  getDepartment,
  createDepartment,
  updateDepartment,
  deleteDepartment,

  // Academic Years
  getAcademicYears,
  getAcademicYear,
  createAcademicYear,
  updateAcademicYear,
  updateAcademicYearStatus,
  setCurrentAcademicYear,
  rolloverAcademicYear,

  // Grading Periods
  getGradingPeriods,
  createGradingPeriod,
  deleteGradingPeriod,
  createGradingPeriods,
  updateGradingPeriod,

  // Holidays
  getHolidays,
  createHoliday,
  deleteHoliday,
  getHolidaySeeds,

  // School Years (Legacy)

  // Audit Log
  getAuditLog,
}

// Export types for use in components
export type { GradingPeriod, CreateGradingPeriodDto, UpdateGradingPeriodDto }
// HolidayOverlapWarning + GradingPeriodUpdateResult are already exported
// as named exports above (Sprint S2.1 additions).

