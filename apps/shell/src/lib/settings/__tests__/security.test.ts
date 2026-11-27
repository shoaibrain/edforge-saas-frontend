import { describe, expect, it } from 'vitest'
import { signInFailureKey } from '../security'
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
