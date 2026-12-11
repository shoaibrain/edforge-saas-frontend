/**
 * The Users & Access person drawer: which school roles can be given, which
 * sessions are live, and the access timeline as readable lines.
 */

import { formatSchoolDate } from '@edforge/date-utils'
import { shownEmail } from '@edforge/types'
import type { ActivityItem, ActivityTone } from '@edforge/ui'
import type { AbacSchoolRole, AccountStatus, PeopleAuditEventDto, SessionResponseDto, UserTimelineEntryDto } from '@aibrains/shared-types'
import type { UserResponseDto } from '../services/users.service'
import { formatAuditValue } from './audit-changes'
import type { SchoolNameOf, Translate } from './users-access'

/** The roles Users & Access gives, most senior first. Student and Parent roles come from their records. */
export const STAFF_SCHOOL_ROLES: readonly AbacSchoolRole[] = ['Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Counselor', 'Nurse', 'Staff']

/** The server sends the account status; a row from before it did reads from the user's status. */
export function accountStatusOf(user: Pick<UserResponseDto, 'accountStatus' | 'status' | 'lastLoginAt'>): AccountStatus {
  if (user.accountStatus) return user.accountStatus
  if (user.status === 'inactive' || user.status === 'suspended') return 'disabled'
  return user.status === 'active' || user.lastLoginAt ? 'active' : 'invited'
}

/** `GET /sessions/user/:id` returns every row; a device is signed in while its row is active and unexpired. */
export function activeSessions(sessions: readonly SessionResponseDto[] | undefined, now: Date = new Date()): SessionResponseDto[] {
  return (sessions ?? []).filter((s) => s.status === 'active' && !(Date.parse(s.expiresAt) <= now.getTime()))
}

const DEVICE_TYPES = ['desktop', 'mobile', 'tablet']

/** "Chrome on Windows", or the kind of device when the browser is unknown. */
export function deviceName(info: { deviceType?: string; browser?: string; os?: string } | undefined, t: Translate): string {
  if (info?.browser && info.os) return t('usersAccess.drawer.devices.on', { browser: info.browser, os: info.os })
  const type = info?.deviceType && DEVICE_TYPES.includes(info.deviceType) ? info.deviceType : 'unknown'
  return info?.browser || info?.os || t(`usersAccess.drawer.devices.type.${type}`)
}

// ============================================================================
// ACCESS TIMELINE
// ============================================================================

export interface TimelineContext {
  t: Translate
  language: string
  schoolName: SchoolNameOf
}

const ROLE_ADDED = new Set(['ROLE_ASSIGNED', 'ROLE_ADDED', 'ROLE_REACTIVATED'])
const ROLE_SET = new Set(['ROLE_UPDATED', 'ROLE_SYNCED_FROM_STAFF'])
const ROLE_ENDED = new Set(['ROLE_DEACTIVATED', 'ROLE_ENDED_WITH_STAFF', 'ROLE_GUARDIAN_GRANT_ENDED', 'ROLE_STUDENT_GRANT_ENDED'])
const ACCOUNT_DISABLED = new Set(['USER_DISABLED', 'USER_DEACTIVATED'])

function rolesOf(snapshot: Record<string, unknown> | undefined): string[] {
  const roles = snapshot?.roles
  if (Array.isArray(roles)) return roles.filter((r): r is string => typeof r === 'string')
  return typeof snapshot?.role === 'string' ? [snapshot.role] : []
}

function roleLabel(role: unknown, t: Translate): string {
  return typeof role === 'string' && role ? t(`usersAccess.schoolRole.${role}`) : t('usersAccess.drawer.timeline.aRole')
}

/** A people audit event as one line: what changed, in words, with its crayon. The audit trail page uses it too. */
export function auditLine(event: PeopleAuditEventDto, ctx: TimelineContext): { tone: ActivityTone; what: string; detail?: string } {
  const { t } = ctx
  const { action, before, after, subject, reason } = event
  const school = subject.schoolId ? ctx.schoolName(subject.schoolId) ?? t('usersAccess.chip.otherSchool') : t('usersAccess.chip.otherSchool')
  const status = (value: unknown) => formatAuditValue('employmentStatus', value, ctx)
  const because = reason ? t('usersAccess.drawer.timeline.reason', { reason }) : undefined
  if (ROLE_ADDED.has(action)) {
    const added = rolesOf(after).find((r) => !rolesOf(before).includes(r)) ?? after?.role
    return { tone: 'violet', what: t('usersAccess.drawer.timeline.roleAdded', { role: roleLabel(added, t), school }) }
  }
  if (action === 'ROLE_CHANGED') {
    return { tone: 'violet', what: t('usersAccess.drawer.timeline.roleChanged', { school, from: roleLabel(before?.role, t), to: roleLabel(after?.role, t) }) }
  }
  if (ROLE_SET.has(action)) {
    const roles = rolesOf(after).map((r) => roleLabel(r, t)).join(', ')
    return { tone: 'violet', what: roles ? t('usersAccess.drawer.timeline.rolesSet', { school, roles }) : t('usersAccess.drawer.timeline.rolesUpdated', { school }) }
  }
  if (ROLE_ENDED.has(action)) {
    return { tone: 'gold', what: t('usersAccess.drawer.timeline.roleEnded', { school }), detail: action === 'ROLE_DEACTIVATED' ? because : undefined }
  }
  if (action === 'ROLE_EXPIRED') return { tone: 'gold', what: t('usersAccess.drawer.timeline.roleExpired', { school }) }
  if (action === 'USER_GLOBAL_ROLE_CHANGED') {
    const role = after?.globalRole === 'TenantAdmin' ? 'TenantAdmin' : 'StandardUser'
    return { tone: 'violet', what: t('usersAccess.drawer.timeline.globalRole', { role: t(`usersAccess.globalRole.${role}`) }) }
  }
  if (action === 'USER_CREATED') return { tone: 'teal', what: t('usersAccess.drawer.timeline.created') }
  if (action === 'USER_ENABLED') return { tone: 'teal', what: t('usersAccess.drawer.timeline.enabled') }
  if (ACCOUNT_DISABLED.has(action)) return { tone: 'red', what: t('usersAccess.drawer.timeline.disabled') }
  if (action === 'USER_UPDATED') return { tone: 'muted', what: t('usersAccess.drawer.timeline.updated') }
  if (action === 'ACCESS_REVOKED') return { tone: 'gold', what: t('usersAccess.drawer.timeline.accessRevoked') }
  if (action === 'USER_EMAIL_CHANGED') return { tone: 'muted', what: t('usersAccess.drawer.timeline.emailChanged') }
  if (action === 'LOGIN_REISSUED') {
    const to = shownEmail(typeof after?.email === 'string' ? after.email : undefined)
    const from = shownEmail(typeof before?.email === 'string' ? before.email : undefined)
    const what = !to
      ? t('usersAccess.drawer.timeline.loginReissued')
      : from
        ? t('usersAccess.drawer.timeline.loginReissuedFromTo', { from, to })
        : t('usersAccess.drawer.timeline.loginReissuedTo', { to })
    return { tone: 'violet', what, detail: because }
  }
  if (action === 'USER_INVITATION_SENT') return { tone: 'teal', what: t('usersAccess.drawer.timeline.invitationSent') }
  if (action === 'GUARDIAN_PORTAL_PROVISIONED') return { tone: 'teal', what: t('usersAccess.drawer.timeline.portalProvisioned') }
  if (action === 'STAFF_EMPLOYMENT_CHANGED' || action === 'STAFF_LIFECYCLE_REPAIRED') {
    return { tone: 'gold', what: t('usersAccess.drawer.timeline.employmentChanged', { status: status(after?.employmentStatus) }), detail: because }
  }
  if (action === 'STAFF_EMPLOYMENT_SCHEDULED') {
    const date = typeof after?.effectiveDate === 'string' ? formatSchoolDate(after.effectiveDate, 'medium', { language: ctx.language }) : ''
    return { tone: 'gold', what: t('usersAccess.drawer.timeline.employmentScheduled', { status: status(after?.employmentStatus), date }), detail: because }
  }
  if (action === 'STAFF_ARCHIVED') return { tone: 'muted', what: t('usersAccess.drawer.timeline.staffArchived') }
  return { tone: 'muted', what: t('usersAccess.drawer.timeline.otherChange') }
}

/** Session rows carry a free-text reason; only the known ones are worth a line, and none of their ids is shown. */
function revokedReason(reason: string | undefined, t: Translate): string | undefined {
  if (!reason) return undefined
  if (reason === 'user_inactive' || reason === 'user_suspended') return t('usersAccess.drawer.timeline.afterDisabled')
  if (reason === 'user_deleted') return t('usersAccess.drawer.timeline.afterDeleted')
  if (reason.startsWith('Global role changed')) return t('usersAccess.drawer.timeline.afterRoleChange')
  return undefined
}

function by(what: string, name: string | undefined, t: Translate): string {
  return name ? t('usersAccess.drawer.timeline.by', { what, name }) : what
}

/**
 * Readable lines, newest first. An invitation shows once: as its invitation
 * entry, not again as the audit row the resend also writes.
 */
export function timelineItems(entries: readonly UserTimelineEntryDto[], ctx: TimelineContext): ActivityItem[] {
  const { t } = ctx
  const when = (at: string) => formatSchoolDate(at, 'medium', { language: ctx.language, secondary: true })
  return entries.flatMap((entry): ActivityItem[] => {
    const base = { id: entry.entryId, kind: entry.kind, when: when(entry.occurredAt) }
    switch (entry.kind) {
      case 'audit': {
        if (entry.event.action === 'USER_INVITATION_SENT') return []
        const line = auditLine(entry.event, ctx)
        return [{ ...base, tone: line.tone, title: by(line.what, entry.actorName, t), detail: line.detail }]
      }
      case 'invitation':
        return [{ ...base, tone: 'teal', title: by(t(`usersAccess.drawer.invite.kind.${entry.invitation.kind}`), entry.sentByName, t) }]
      case 'sign_in': {
        const device = deviceName(entry, t)
        return [{ ...base, tone: entry.outcome === 'success' ? 'blue' : 'red', title: t(`usersAccess.drawer.timeline.signIn.${entry.outcome}`, { device }) }]
      }
      case 'sessions_revoked':
        return [{ ...base, tone: 'gold', title: t('usersAccess.drawer.timeline.signedOut', { count: entry.count }), detail: revokedReason(entry.reason, t) }]
      default:
        return []
    }
  })
}
