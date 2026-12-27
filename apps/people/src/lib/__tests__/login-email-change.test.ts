/**
 * Change login email, the pure parts: who is offered the action, how every
 * server answer reads, how a failed resend reads, and the moved-login guard
 * that keeps a stale staff read from bringing back the old user id.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import type { LoginEmailChangeResultDto, StaffResponseDto } from '@aibrains/shared-types'
import { isPlaceholderEmail, normalizedEmail } from '@edforge/types'
import { canChangeLoginEmail, loginEmailChangeError, resendInvitationError } from '../staff-lifecycle'
import { forgetMovedLogins, isLoginMovePending, rememberMovedLogin, withMovedLogin } from '../moved-logins'

const t = (key: string, values?: Record<string, unknown>) => (values?.name ? `${key}:${values.name}` : key)

function answered(status: number | undefined, body: Record<string, unknown> = {}) {
  return Object.assign(new Error('failed'), status === undefined ? {} : { response: { status, data: { statusCode: status, message: 'server words', ...body } } })
}

const STAFF = { staffId: 'staff-1', userId: 'old-sub', accessStatus: 'invited', employmentStatus: 'active', email: 'asha@pending.edforge.invalid' } as StaffResponseDto
const RESULT = { userId: 'new-sub', previousUserId: 'old-sub', email: 'asha@school.example', accountStatus: 'invited' } as LoginEmailChangeResultDto

describe('isPlaceholderEmail', () => {
  it('matches only the .invalid top-level domain, like the server', () => {
    expect(isPlaceholderEmail('Asha@Pending.Edforge.INVALID ')).toBe(true)
    expect(isPlaceholderEmail('asha@school.test')).toBe(false)
    expect(isPlaceholderEmail('asha@example.com')).toBe(false)
    expect(isPlaceholderEmail('invalid')).toBe(false)
    expect(isPlaceholderEmail(undefined)).toBe(false)
    expect(normalizedEmail('  A@B.Example ')).toBe('a@b.example')
  })
})

describe('canChangeLoginEmail', () => {
  const base = { viewerIsTenantAdmin: true, viewerId: 'me', staff: STAFF, targetIsTenantAdmin: false }

  it('offers it to an admin for an invited, employed, non-admin login that is not their own', () => {
    expect(canChangeLoginEmail(base)).toBe(true)
  })

  it.each([
    ['viewer is not an admin', { viewerIsTenantAdmin: false }],
    ['the login is the viewer', { viewerId: 'old-sub' }],
    ['the target is an admin', { targetIsTenantAdmin: true }],
    ['the target role is still loading', { targetIsTenantAdmin: undefined }],
    ['the login has been used', { staff: { ...STAFF, accessStatus: 'active' } }],
    ['there is no login', { staff: { ...STAFF, userId: undefined, accessStatus: 'none' } }],
    ['the staff member is suspended', { staff: { ...STAFF, employmentStatus: 'suspended' } }],
    ['the staff member is archived', { staff: { ...STAFF, archivedAt: '2026-12-01T00:00:00Z' } }],
  ])('hides it when %s', (_why, change) => {
    expect(canChangeLoginEmail({ ...base, ...change } as Parameters<typeof canChangeLoginEmail>[0])).toBe(false)
  })
})

describe('loginEmailChangeError', () => {
  it.each([
    [answered(409, { code: 'IDEMPOTENCY_KEY_FAILED' }), { kind: 'retry' }],
    [answered(409, { code: 'IDEMPOTENCY_KEY_IN_PROGRESS' }), { kind: 'keepKey' }],
    [answered(400, { code: 'EMAIL_UNCHANGED' }), { kind: 'unchanged' }],
    [answered(403, { message: 'Forbidden' }), { kind: 'silent' }],
    [answered(409, { code: 'EMAIL_IN_USE' }), { kind: 'shown', text: 'changeEmail.error.inUse:Asha', tone: 'warning', field: 'email' }],
    [answered(400, { code: 'EMAIL_NOT_DELIVERABLE' }), { kind: 'shown', text: 'changeEmail.error.notDeliverable:Asha', tone: 'warning', field: 'email' }],
    [answered(409, { code: 'STAFF_NOT_ACTIVE', use: 'PATCH /staff/:staffId/employment-status' }), { kind: 'shown', text: 'changeEmail.error.notActive:Asha', tone: 'warning' }],
    [answered(409, { code: 'STAFF_HAS_NO_LOGIN' }), { kind: 'shown', text: 'changeEmail.error.noLogin:Asha', tone: 'info', reload: true }],
    [answered(409, { code: 'LOGIN_EMAIL_CHANGE_CONFLICT' }), { kind: 'shown', text: 'changeEmail.error.conflict:Asha', tone: 'info', reload: true }],
    [answered(409, { code: 'LOGIN_EMAIL_CHANGE_IN_PROGRESS' }), { kind: 'shown', text: 'changeEmail.error.inProgress:Asha', tone: 'warning' }],
    [answered(409, { code: 'IDEMPOTENCY_KEY_REUSE_WITH_DIFFERENT_BODY' }), { kind: 'shown', text: 'changeEmail.error.generic:Asha', tone: 'warning' }],
    [answered(400, { code: 'IDEMPOTENCY_KEY_REQUIRED' }), { kind: 'shown', text: 'changeEmail.error.generic:Asha', tone: 'warning' }],
    [answered(404), { kind: 'shown', text: 'changeEmail.error.gone:Asha', tone: 'danger' }],
    [answered(500), { kind: 'shown', text: 'changeEmail.error.unreachable:Asha', tone: 'warning' }],
    [answered(undefined), { kind: 'shown', text: 'changeEmail.error.unreachable:Asha', tone: 'warning' }],
  ])('maps %#', (err, expected) => {
    expect(loginEmailChangeError(err, t, 'Asha')).toEqual(expected)
  })

  it.each(['self', 'admin_target', 'signed_in', 'disabled', 'portal_link', 'other_records', 'other_staff', 'login_missing'])(
    'words the %s refusal from its reason, never from the message',
    (reason) => {
      const out = loginEmailChangeError(answered(409, { code: 'LOGIN_EMAIL_CHANGE_NOT_AVAILABLE', reason }), t, 'Asha')
      expect(out).toEqual({ kind: 'shown', text: `changeEmail.error.refusal.${reason}:Asha`, tone: 'warning' })
    },
  )

  it('words an unknown refusal reason generically', () => {
    expect(loginEmailChangeError(answered(409, { code: 'LOGIN_EMAIL_CHANGE_NOT_AVAILABLE', reason: 'new_thing' }), t, 'Asha'))
      .toEqual({ kind: 'shown', text: 'changeEmail.error.refusal.unknown:Asha', tone: 'warning' })
  })
})

describe('resendInvitationError', () => {
  it('tells a placeholder login and a moved login apart from other failures', () => {
    expect(resendInvitationError(answered(409, { code: 'EMAIL_NOT_DELIVERABLE', use: 'PATCH /staff/:staffId/account' }))).toBe('notDeliverable')
    expect(resendInvitationError(answered(404))).toBe('gone')
    expect(resendInvitationError(answered(500))).toBe('failed')
    expect(resendInvitationError(answered(undefined))).toBe('failed')
  })
})

describe('moved logins', () => {
  beforeEach(() => forgetMovedLogins())

  it('puts the new login back into a stale read that still names the old one', () => {
    rememberMovedLogin('staff-1', RESULT, 1_000)
    expect(withMovedLogin(STAFF, 2_000)).toMatchObject({ userId: 'new-sub', email: 'asha@school.example', accessStatus: 'invited' })
    expect(isLoginMovePending('staff-1', 2_000)).toBe(true)
  })

  it('stops once a read names the new login', () => {
    rememberMovedLogin('staff-1', RESULT, 1_000)
    const fresh = { ...STAFF, userId: 'new-sub', email: 'asha@school.example' }
    expect(withMovedLogin(fresh, 2_000)).toBe(fresh)
    expect(isLoginMovePending('staff-1', 2_000)).toBe(false)
  })

  it('leaves other staff and a later, different login alone, and expires after two minutes', () => {
    rememberMovedLogin('staff-1', RESULT, 1_000)
    const other = { ...STAFF, staffId: 'staff-2' }
    expect(withMovedLogin(other, 2_000)).toBe(other)
    const relinked = { ...STAFF, userId: 'someone-else' }
    expect(withMovedLogin(relinked, 2_000)).toBe(relinked)
    expect(withMovedLogin(STAFF, 1_000 + 2 * 60_000 + 1)).toBe(STAFF)
    expect(isLoginMovePending('staff-1', 1_000 + 2 * 60_000 + 1)).toBe(false)
  })
})
