/**
 * Person drawer model: live sessions, device names, and the access timeline
 * as readable lines.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest'
import { i18n, initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import type { SessionResponseDto, UserTimelineEntryDto } from '@aibrains/shared-types'
import { accountStatusOf, activeSessions, deviceName, timelineItems } from '../person-access'

const t = (key: string, values?: Record<string, unknown>) => i18n.t(`settings:${key}`, values)
const schoolName = (id: string) => (id === 'school-hill' ? 'Hillside School' : undefined)
const ctx = { t, language: 'en', schoolName }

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
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, dateFormat: 'DD/MM/YYYY' })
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
      ['Global role changed to Organization admin', 'violet'],
    ])
    expect(items[2].detail).toBe('Reason: Left the school')
    expect(items[0].when).toBe('8 Mangsir 2083 · Nov 24, 2026')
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
    const titles = timelineItems(['USER_CREATED', 'USER_DISABLED', 'USER_ENABLED', 'SOMETHING_NEW'].map((a) => audit(a, { subject: { userId: 'user-a' } })), ctx).map((i) => i.title)
    expect(titles).toEqual(['Account created', 'Account disabled', 'Account enabled', 'Access changed'])
  })

  it('names staff and sign-in email changes, with the employment status in words', () => {
    const items = timelineItems(
      [
        audit('STAFF_EMPLOYMENT_CHANGED', { subject: { staffId: 'staff-a', userId: 'user-a' }, before: { employmentStatus: 'active' }, after: { employmentStatus: 'on_leave' }, reason: 'Maternity leave' }),
        audit('STAFF_EMPLOYMENT_SCHEDULED', { subject: { staffId: 'staff-a' }, after: { employmentStatus: 'resigned', effectiveDate: '2026-12-01' } }),
        audit('STAFF_ARCHIVED', { subject: { staffId: 'staff-a' } }),
        audit('USER_EMAIL_CHANGED', { subject: { userId: 'user-a' }, actor: { userId: 'email-sync', kind: 'system' } }),
      ],
      ctx,
    )
    expect(items.map((i) => [i.title, i.detail])).toEqual([
      ['Employment status changed to On leave', 'Reason: Maternity leave'],
      ['Employment status change to Resigned scheduled for 15 Mangsir 2083', undefined],
      ['Staff record archived', undefined],
      ['Sign-in email changed', undefined],
    ])
  })

  it('names a login email change, never showing a placeholder address, and the email_changed invite', () => {
    const moved = (before: string, after: string) =>
      audit('LOGIN_REISSUED', { subject: { userId: 'user-new' }, before: { userId: 'user-old', email: before }, after: { userId: 'user-new', email: after }, reason: 'Placeholder from the import' })
    const items = timelineItems(
      [
        moved('asha.rai@pending.edforge.invalid', 'asha@school.example'),
        moved('asha@typo.example', 'asha@school.example'),
        {
          kind: 'invitation',
          entryId: 'inv-1',
          occurredAt: '2026-11-24T06:00:00.000Z',
          invitation: { invitationId: 'inv-1', userId: 'user-new', kind: 'email_changed', sentAt: '2026-11-24T06:00:00.000Z', sentBy: 'user-admin', expiresAt: '2026-12-01T06:00:00.000Z' },
        },
      ],
      ctx,
    )
    const titled = (title: string) => items.find((i) => i.title === title)
    expect(titled('Login email changed to asha@school.example')).toMatchObject({ detail: 'Reason: Placeholder from the import' })
    expect(titled('Login email changed from asha@typo.example to asha@school.example')).toBeDefined()
    expect(items.some((i) => String(i.title).startsWith('Login email changed, new invite sent'))).toBe(true)
    expect(items.map((i) => i.title).join(' ')).not.toContain('.invalid')
  })
})
