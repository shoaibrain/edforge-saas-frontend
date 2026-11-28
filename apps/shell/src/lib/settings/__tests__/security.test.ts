import { describe, expect, it } from 'vitest'
import { groupSessions, protectionStatus, signInFailureKey } from '../security'
import { isAdminTwoStepRefusal, signInErrorMessage } from '../../auth/sign-in-errors'

describe('signInFailureKey', () => {
  it.each([
    ['Incorrect username or password.', 'wrongPassword'],
    ['Invalid TOTP code', 'wrongCode'],
    ['Password attempts exceeded', 'tooManyAttempts'],
    ['User is disabled.', 'accountDisabled'],
    ['MFA is required for tenant admins', 'twoStepRequired'],
    ['something new', 'other'],
  ])('reads %s as %s', (reason, key) => {
    expect(signInFailureKey({ status: 'failed', failureReason: reason })).toBe(key)
  })

  it('names a blocked sign-in with no reason', () => {
    expect(signInFailureKey({ status: 'blocked' })).toBe('blocked')
  })
})

describe('the admin two-step refusal at sign-in', () => {
  const refused = Object.assign(new Error('PostAuthentication failed with error MFA is required for organization admins.'), { name: 'UserLambdaValidationException' })
  const t = (key: string, fallback: string) => `${key}|${fallback}`

  it('is told apart from other trigger failures', () => {
    expect(isAdminTwoStepRefusal(refused)).toBe(true)
    expect(isAdminTwoStepRefusal(Object.assign(new Error('PostAuthentication failed with error timeout'), { name: 'UserLambdaValidationException' }))).toBe(false)
  })

  it('says two-step is required for admins and who can help, not "We couldn\'t sign you in"', () => {
    const message = signInErrorMessage(refused, t)
    expect(message).toContain('settings:security.page.adminTwoStepRequired')
    expect(message).not.toContain('signInGenericError')
  })
})

describe('groupSessions', () => {
  const s = (id: string, browser: string, os: string, at: string, isCurrent = false) =>
    ({ sessionId: id, deviceName: '', deviceType: 'desktop', browser, os, ipAddress: '192.0.2.1', lastActivityAt: at, createdAt: at, isCurrent }) as const

  it('folds the same browser and system into one row, newest first, this device on its own and first', () => {
    const groups = groupSessions([
      s('a', 'Chrome', 'macOS', '2026-11-20T09:00:00Z'),
      s('b', 'Safari', 'iOS', '2026-11-25T09:00:00Z'),
      s('c', 'chrome ', 'macOS', '2026-11-22T09:00:00Z'),
      s('d', 'Chrome', 'macOS', '2026-11-21T09:00:00Z', true),
    ])
    expect(groups.map((g) => [g.isCurrent, g.sessions.map((x) => x.sessionId)])).toEqual([
      [true, ['d']],
      [false, ['b']],
      [false, ['c', 'a']],
    ])
    expect(groups[2].lastActivityAt).toBe('2026-11-22T09:00:00Z')
  })

  it('never folds sessions whose browser and system are unknown into one sign-out', () => {
    const groups = groupSessions([s('x', '', '', '2026-11-20T09:00:00Z'), s('y', '', '', '2026-11-21T09:00:00Z')])
    expect(groups.map((g) => g.sessions.length)).toEqual([1, 1])
  })
})

describe('protectionStatus', () => {
  it('never claims a state it could not read', () => {
    expect(protectionStatus({ isPending: false, isError: true, twoStepOn: undefined })).toBe('unknown')
    expect(protectionStatus({ isPending: true, isError: false, twoStepOn: undefined })).toBe('checking')
    expect(protectionStatus({ isPending: false, isError: false, twoStepOn: true })).toBe('protected')
    expect(protectionStatus({ isPending: false, isError: false, twoStepOn: false })).toBe('needsTwoStep')
  })
})
