/**
 * Staff lifecycle on the server's terms: which status changes are allowed,
 * who can be given a login, a dry-run plan in plain words, and every refusal
 * the staff writes send.
 */

import { readApiError } from '@edforge/api-client/errors'
import type { PreviewLine } from '@edforge/ui'
import type { AssignStaffToSchoolDto, EmploymentHistoryResponseDto, EmploymentStatus, StaffAssignmentResponseDto, StaffLifecycleEffect, StaffLifecyclePlanDto, StaffResponseDto } from '@aibrains/shared-types'
import { getRoleI18nKey } from '../components/staff/StaffRoleBadge'

export type Translate = (key: string, values?: Record<string, unknown>) => string

/** Employment that has ended: it can only be rehired, and it can be archived. */
export const ENDED_EMPLOYMENT: ReadonlySet<string> = new Set<EmploymentStatus>(['terminated', 'resigned', 'retired'])

/** The server refuses a login or a new assignment (STAFF_NOT_ACTIVE) to staff in these, and to archived staff. */
const LOGIN_BLOCKED: ReadonlySet<string> = new Set<EmploymentStatus>(['terminated', 'resigned', 'retired', 'suspended'])

/** The transitions the server accepts (CORE-6.B01). A refusal carries the server's own list in `allowed`. */
const ALLOWED_NEXT: Record<EmploymentStatus, EmploymentStatus[]> = {
  active: ['terminated', 'resigned', 'retired', 'suspended', 'on_leave'],
  on_leave: ['active', 'terminated', 'resigned', 'retired', 'suspended'],
  suspended: ['active', 'terminated', 'resigned', 'retired'],
  terminated: ['active'],
  resigned: ['active'],
  retired: ['active'],
}

export function allowedNextStatuses(current: string): EmploymentStatus[] {
  return ALLOWED_NEXT[current as EmploymentStatus] ?? []
}

export function canGiveLogin(staff: Pick<StaffResponseDto, 'userId' | 'employmentStatus' | 'archivedAt'>): boolean {
  return !staff.userId && !staff.archivedAt && !LOGIN_BLOCKED.has(staff.employmentStatus)
}

/** How a missing primary assignment is put back: a new one, or the one already at the school made primary. */
export type PrimaryRepair = { kind: 'create'; data: AssignStaffToSchoolDto } | { kind: 'promote'; assignmentId: string }

/**
 * Someone on staff has one active primary school assignment, written with
 * their record. A record without one (older data) is repaired at its own
 * school with the job it already holds; null when nothing is missing or the
 * server would refuse the write.
 */
export function primaryRepair(
  staff: Pick<StaffResponseDto, 'primarySchoolId' | 'role' | 'hireDate' | 'employmentStatus' | 'archivedAt' | 'departmentId' | 'title'>,
  assignments: readonly Pick<StaffAssignmentResponseDto, 'assignmentId' | 'schoolId' | 'isPrimary' | 'assignmentStatus'>[],
  today: string,
): PrimaryRepair | null {
  if (!staff.primarySchoolId || staff.archivedAt || LOGIN_BLOCKED.has(staff.employmentStatus)) return null
  const active = assignments.filter((a) => a.assignmentStatus === 'active')
  if (active.some((a) => a.isPrimary)) return null
  const here = active.find((a) => a.schoolId === staff.primarySchoolId)
  if (here) return { kind: 'promote', assignmentId: here.assignmentId }
  return {
    kind: 'create',
    data: {
      schoolId: staff.primarySchoolId,
      role: staff.role,
      isPrimary: true,
      beginDate: staff.hireDate?.slice(0, 10) || today,
      fullTimeEquivalency: 1,
      ...(staff.departmentId && { departmentId: staff.departmentId }),
      ...(staff.title && { positionTitle: staff.title.slice(0, 100) }),
    },
  }
}

/**
 * The start date can be corrected while the person has never left or been
 * rehired; after that it anchors the history. Not until the history has loaded.
 */
export function canEditHireDate(
  staff: Pick<StaffResponseDto, 'employmentStatus' | 'terminationDate'>,
  history: readonly Pick<EmploymentHistoryResponseDto, 'previousStatus' | 'newStatus'>[] | undefined,
): boolean {
  if (!history || staff.terminationDate || ENDED_EMPLOYMENT.has(staff.employmentStatus)) return false
  return !history.some((h) => ENDED_EMPLOYMENT.has(h.newStatus) || ENDED_EMPLOYMENT.has(h.previousStatus))
}

export function statusLabel(t: Translate, status: string): string {
  return t(`employmentStatus.${status.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}`, { defaultValue: status })
}

const SCHOOL_ROLES = new Set(['Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Staff', 'Counselor', 'Nurse', 'Student', 'Parent'])

/** A school role (`Teacher`, `Parent`) or a staff assignment role (`vice_principal`). */
export function roleLabel(t: Translate, role: string): string {
  return SCHOOL_ROLES.has(role) ? t(`lifecycle.schoolRole.${role}`) : t(`roles.${getRoleI18nKey(role)}`, { defaultValue: role })
}

const TAKES_ACCESS: ReadonlySet<StaffLifecycleEffect['kind']> = new Set([
  'end_assignment',
  'remove_staff_grant',
  'disable_login',
  'end_sessions',
  'demote_tenant_admin',
])

const isDeferred = (effect: StaffLifecycleEffect) => 'deferred' in effect && effect.deferred === true

/** Whether the change takes access away (ends a role, a sign-in or the sessions), so it needs confirming. */
export function takesAccess(plan: StaffLifecyclePlanDto): boolean {
  return plan.effects.some((e) => TAKES_ACCESS.has(e.kind) && !isDeferred(e))
}

export interface PlanWords {
  t: Translate
  schoolName: (schoolId: string) => string | undefined
  formatDate: (date: string) => string
}

/** Each effect of the plan as a line: red takes away, teal keeps or restores, blue tidies, muted is held back. */
export function planLines(plan: StaffLifecyclePlanDto, { t, schoolName, formatDate }: PlanWords): PreviewLine[] {
  const school = (id: string) => schoolName(id) ?? t('lifecycle.otherSchool')
  return plan.effects.map((effect, i): PreviewLine => {
    const id = `${effect.kind}-${i}`
    const deferred = isDeferred(effect) ? t('lifecycle.effect.deferred') : undefined
    switch (effect.kind) {
      case 'end_assignment':
        return { id, tone: 'red', label: t('lifecycle.effect.end_assignment', { role: roleLabel(t, effect.role), school: school(effect.schoolId), date: formatDate(effect.endDate) }) }
      case 'remove_staff_grant':
        return { id, tone: 'red', label: t('lifecycle.effect.remove_staff_grant', { role: roleLabel(t, effect.role), school: school(effect.schoolId) }) }
      case 'keep_grant':
        return { id, tone: 'teal', label: t('lifecycle.effect.keep_grant', { role: roleLabel(t, effect.role), school: school(effect.schoolId) }), detail: t('lifecycle.effect.keep_grant_detail') }
      case 'enable_login':
        return { id, tone: deferred ? 'muted' : 'teal', label: t('lifecycle.effect.enable_login'), detail: deferred }
      case 'clear_termination':
        return { id, tone: 'blue', label: t('lifecycle.effect.clear_termination'), detail: t('lifecycle.effect.clear_termination_detail') }
      default:
        return { id, tone: deferred ? 'muted' : 'red', label: t(`lifecycle.effect.${effect.kind}`), detail: deferred }
    }
  })
}

// ============================================================================
// REFUSALS
// ============================================================================

/** Red: blocked. Gold: do something else first. Blue: the record changed and was reloaded. */
export type RefusalTone = 'danger' | 'warning' | 'info'

export interface StaffRefusal {
  code: string
  text: string
  tone: RefusalTone
}

const REFUSALS: Record<string, { key: string; tone: RefusalTone }> = {
  EMPLOYMENT_STATUS_UNCHANGED: { key: 'unchanged', tone: 'info' },
  EMPLOYMENT_STATUS_CHANGED: { key: 'statusChanged', tone: 'info' },
  SCHEDULED_TRANSITION_PENDING: { key: 'pending', tone: 'warning' },
  SELF_LIFECYCLE_FORBIDDEN: { key: 'self', tone: 'danger' },
  STAFF_ALREADY_HAS_LOGIN: { key: 'hasLogin', tone: 'info' },
  USER_LINKED_TO_OTHER_STAFF: { key: 'linkedToOther', tone: 'danger' },
  STAFF_USER_LINK_CONFLICT: { key: 'linkConflict', tone: 'danger' },
  STAFF_NOT_ACTIVE: { key: 'notActive', tone: 'warning' },
  EMAIL_IN_USE: { key: 'emailInUse', tone: 'danger' },
  STAFF_EMPLOYMENT_NOT_ENDED: { key: 'notEnded', tone: 'warning' },
  STAFF_ALREADY_ARCHIVED: { key: 'archived', tone: 'info' },
}

/**
 * A staff write the server refused, in the same words wherever it shows; null
 * for an error to show as is. `name` is the staff member's first name.
 */
export function staffRefusal(err: unknown, t: Translate, name: string): StaffRefusal | null {
  const { code, payload } = readApiError(err)
  if (!code) return null
  if (code === 'INVALID_EMPLOYMENT_TRANSITION') {
    const allowed = Array.isArray(payload.allowed) ? payload.allowed.filter((s): s is string => typeof s === 'string') : []
    return {
      code,
      tone: 'warning',
      text: allowed.length
        ? t('refusal.invalid', { name, allowed: allowed.map((s) => statusLabel(t, s)).join(', ') })
        : t('refusal.invalidNone', { name }),
    }
  }
  const known = REFUSALS[code]
  return known ? { code, text: t(`refusal.${known.key}`, { name }), tone: known.tone } : null
}

/** The statuses a refusal says are allowed, when it says so. */
export function refusalAllowed(err: unknown): EmploymentStatus[] | null {
  const { code, payload } = readApiError(err)
  if (code !== 'INVALID_EMPLOYMENT_TRANSITION' || !Array.isArray(payload.allowed)) return null
  return payload.allowed.filter((s): s is EmploymentStatus => typeof s === 'string')
}
