/**
 * Person drawer model: live sessions, device names, the refusals read from
 * the wire envelope, and the access timeline as readable lines.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest'
import { i18n, initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import type { SessionResponseDto, UserTimelineEntryDto } from '@aibrains/shared-types'
import { accountRefusal, accountStatusOf, activeSessions, deviceName, roleRefusal, timelineItems } from '../person-access'

const t = (key: string, values?: Record<string, unknown>) => i18n.t(`settings:${key}`, values)
const schoolName = (id: string) => (id === 'school-hill' ? 'Hillside School' : undefined)
const ctx = { t, language: 'en', schoolName }

function refused(status: number, body: Record<string, unknown>) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data: { statusCode: status, errorCode: 'ERROR', message: 'refused', timestamp: '2026-11-24T06:00:00.000Z', requestId: 'req-test', path: '/users/user-a', ...body } },
  })
}

function session(extra: Partial<SessionResponseDto>): SessionResponseDto {
  return { sessionId: 's', userId: 'user-a', status: 'active', createdAt: '2026-11-20T06:00:00.000Z', expiresAt: '2026-12-20T06:00:00.000Z', ...extra }
}

const audit = (action: string, extra: Record<string, unknown> = {}): UserTimelineEntryDto => ({
  kind: 'audit',
  entryId: `audit-${action}`,
  occurredAt: '2026-11-24T06:00:00.000Z',
  event: {
    auditId: `a-${action}`,
    occurredAt: '2026-11-24T06:00:00.000Z',
    action,
    actor: { userId: 'user-admin', kind: 'user' },
    target: { type: 'ROLE_ASSIGNMENT', id: 'USER#user-a#ROLE#school-hill' },
    subject: { userId: 'user-a', schoolId: 'school-hill' },
    ...extra,
  },
})

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
})

afterEach(() => resetSchoolContext())

describe('account status', () => {
  it('uses the server value, and reads an older row from its status', () => {
    expect(accountStatusOf({ accountStatus: 'expired', status: 'pending' })).toBe('expired')
    expect(accountStatusOf({ status: 'inactive' })).toBe('disabled')
    expect(accountStatusOf({ status: 'pending', lastLoginAt: '2026-11-20T06:00:00.000Z' })).toBe('active')
    expect(accountStatusOf({ status: 'pending' })).toBe('invited')
  })
})

describe('devices', () => {
  it('counts only active, unexpired sessions', () => {
    const now = new Date('2026-11-24T06:00:00.000Z')
    const live = activeSessions(
      [
        session({ sessionId: 'live' }),
        session({ sessionId: 'revoked', status: 'revoked' }),
        session({ sessionId: 'expired-row', status: 'expired' }),
        session({ sessionId: 'lapsed', expiresAt: '2026-11-23T06:00:00.000Z' }),
      ],
      now,
    )
    expect(live.map((s) => s.sessionId)).toEqual(['live'])
  })

  it('names a device by browser and system, else by its kind', () => {
    expect(deviceName({ deviceType: 'desktop', browser: 'Chrome', os: 'Windows' }, t)).toBe('Chrome on Windows')
    expect(deviceName({ deviceType: 'mobile' }, t)).toBe('Phone')
    expect(deviceName({ deviceType: 'toaster' }, t)).toBe('Unknown device')
    expect(deviceName(undefined, t)).toBe('Unknown device')
  })
})

describe('refusals', () => {
  it('maps each DELEGATION_DENIED reason, and an unknown one to the general rule', () => {
    expect(roleRefusal(refused(403, { code: 'DELEGATION_DENIED', reason: 'TARGET_NOT_JUNIOR' }))).toEqual({ key: 'usersAccess.drawer.refusal.delegation.TARGET_NOT_JUNIOR', tone: 'warning' })
    expect(roleRefusal(refused(403, { code: 'DELEGATION_DENIED', reason: 'SOMETHING_NEW' }))?.key).toBe('usersAccess.drawer.refusal.delegation.other')
  })

  it('reads VERSION_CONFLICT and an already-ended role as a reload', () => {
    expect(roleRefusal(refused(409, { code: 'VERSION_CONFLICT' }))).toEqual({ key: 'usersAccess.drawer.refusal.versionConflict', tone: 'info' })
    expect(roleRefusal(refused(404, {}))).toEqual({ key: 'usersAccess.drawer.refusal.roleGone', tone: 'info' })
    expect(roleRefusal(refused(500, {}))).toBeNull()
  })

  it('maps the account refusals', () => {
    expect(accountRefusal(refused(409, { code: 'LAST_TENANT_ADMIN' }))?.key).toBe('usersAccess.drawer.refusal.lastTenantAdmin')
    expect(accountRefusal(refused(409, { code: 'SELF_DEACTIVATION_FORBIDDEN' }))?.key).toBe('usersAccess.drawer.refusal.self')
    expect(accountRefusal(refused(409, { code: 'VERSION_CONFLICT' }))?.tone).toBe('info')
    expect(accountRefusal(refused(409, { code: 'EMAIL_IN_USE' }))).toBeNull()
  })
})

describe('access timeline lines', () => {
  it('names role changes with the school, the roles and who made them, BS first with AD', () => {
    const items = timelineItems(
      [
        { ...audit('ROLE_ADDED', { before: { role: 'Teacher', roles: ['Teacher'] }, after: { role: 'Teacher', roles: ['Teacher', 'Accountant'] } }), actorName: 'Asha Admin' },
        audit('ROLE_CHANGED', { before: { role: 'Teacher' }, after: { role: 'Principal' } }),
        audit('ROLE_DEACTIVATED', { reason: 'Left the school' }),
        audit('USER_GLOBAL_ROLE_CHANGED', { after: { globalRole: 'TenantAdmin' }, subject: { userId: 'user-a' } }),
      ],
      ctx,
    )
    expect(items.map((i) => [i.title, i.tone])).toEqual([
      ['Accountant role added at Hillside School by Asha Admin', 'violet'],
      ['Role at Hillside School changed from Teacher to Principal', 'violet'],
      ['Roles at Hillside School ended', 'gold'],
      ['Global role changed to Tenant admin', 'violet'],
    ])
    expect(items[2].detail).toBe('Reason: Left the school')
    expect(items[0].when).toBe('9 Mangsir 2083 · Nov 24, 2026')
    expect(items[0].kind).toBe('audit')
  })

  it('shows an invitation once, as its invitation entry', () => {
    const items = timelineItems(
      [
        audit('USER_INVITATION_SENT', { subject: { userId: 'user-a' } }),
        {
          kind: 'invitation',
          entryId: 'inv-1',
          occurredAt: '2026-11-24T06:00:00.000Z',
          invitation: { invitationId: 'inv-1', userId: 'user-a', kind: 'resent', sentAt: '2026-11-24T06:00:00.000Z', sentBy: 'user-admin', expiresAt: '2026-12-01T06:00:00.000Z' },
          sentByName: 'Asha Admin',
        },
      ],
      ctx,
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ kind: 'invitation', tone: 'teal', title: 'Invite resent by Asha Admin' })
  })

  it('says where people signed in, and how many sessions ended, without the raw reason', () => {
    const items = timelineItems(
      [
        { kind: 'sign_in', entryId: 'in-1', occurredAt: '2026-11-24T06:00:00.000Z', outcome: 'success', browser: 'Chrome', os: 'Windows' },
        { kind: 'sign_in', entryId: 'in-2', occurredAt: '2026-11-24T05:00:00.000Z', outcome: 'failed', deviceType: 'mobile' },
        { kind: 'sessions_revoked', entryId: 'out-1', occurredAt: '2026-11-23T06:00:00.000Z', count: 2, reason: 'user_inactive' },
        { kind: 'sessions_revoked', entryId: 'out-2', occurredAt: '2026-11-22T06:00:00.000Z', count: 1, reason: 'Global role changed from TenantUser to TenantAdmin by user-admin' },
        { kind: 'sessions_revoked', entryId: 'out-3', occurredAt: '2026-11-21T06:00:00.000Z', count: 1, reason: 'something internal' },
      ],
      ctx,
    )
    expect(items.map((i) => [i.title, i.tone, i.detail])).toEqual([
      ['Signed in on Chrome on Windows', 'blue', undefined],
      ['Sign-in failed on Phone', 'red', undefined],
      ['Signed out of 2 devices', 'gold', 'After the account was disabled'],
      ['Signed out of 1 device', 'gold', 'After a global role change'],
      ['Signed out of 1 device', 'gold', undefined],
    ])
  })

  it('names account changes and falls back for an action it does not know', () => {
    const titles = timelineItems(['USER_CREATED', 'USER_DISABLED', 'USER_ENABLED', 'STAFF_ARCHIVED'].map((a) => audit(a, { subject: { userId: 'user-a' } })), ctx).map((i) => i.title)
    expect(titles).toEqual(['Account created', 'Account disabled', 'Account enabled', 'Access changed'])
  })
})
