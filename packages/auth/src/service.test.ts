import { beforeEach, describe, expect, it, vi } from 'vitest'

const amplify = vi.hoisted(() => ({
  signOut: vi.fn(),
  confirmSignIn: vi.fn(),
  setUpTOTP: vi.fn(),
  verifyTOTPSetup: vi.fn(),
  updateMFAPreference: vi.fn(),
  fetchMFAPreference: vi.fn(),
  fetchAuthSession: vi.fn(),
}))
vi.mock('aws-amplify/auth', () => amplify)
const hub = vi.hoisted(() => ({ listen: vi.fn() }))
vi.mock('aws-amplify/utils', () => ({ Hub: hub }))

import { confirmTotpCode, confirmTotpSetup, checkSession, disableTotp, getMfaPreference, logout, mfaCodeErrorOf, startTotpSetup, subscribeToAuthChanges } from './service'

beforeEach(() => vi.clearAllMocks())

describe('logout', () => {
  it('signs this device out only, not every device', async () => {
    amplify.signOut.mockResolvedValue(undefined)
    await logout()
    expect(amplify.signOut).toHaveBeenCalledTimes(1)
    expect(amplify.signOut.mock.calls[0][0]?.global).not.toBe(true)
  })
})

const named = (name: string) => Object.assign(new Error(name), { name })

describe('a session that cannot be renewed', () => {
  it.each(['NetworkError', 'InternalErrorException', 'TooManyRequestsException'])('%s keeps it: Cognito was out of reach', async (name) => {
    amplify.fetchAuthSession.mockRejectedValue(named(name))
    await expect(checkSession()).resolves.toBe('unreachable')
  })

  it('a refused or missing token is not out of reach', async () => {
    amplify.fetchAuthSession.mockRejectedValueOnce(named('TokenRevokedException')).mockResolvedValueOnce({})
    await expect(checkSession()).resolves.toBe('signed-out')
    await expect(checkSession()).resolves.toBe('signed-out')
  })

  it('a token that renews is valid', async () => {
    amplify.fetchAuthSession.mockResolvedValue({ tokens: { idToken: 'id' } })
    await expect(checkSession()).resolves.toBe('valid')
  })

  it('tells the app a failed renewal ends the session only when it is over', () => {
    const callback = vi.fn()
    subscribeToAuthChanges(callback)
    const emit = (name: string) => hub.listen.mock.calls[0][1]({ payload: { event: 'tokenRefresh_failure', data: { error: named(name) } } })
    emit('NetworkError')
    expect(callback.mock.calls).toEqual([['tokenRefresh_unreachable']])
    emit('NotAuthorizedException')
    expect(callback).toHaveBeenCalledWith('tokenRefresh_failure')
  })
})

describe('two-step sign-in', () => {
  it('answers the TOTP sign-in step with the code', async () => {
    amplify.confirmSignIn.mockResolvedValue({ isSignedIn: true, nextStep: { signInStep: 'DONE' } })
    await expect(confirmTotpCode('123456')).resolves.toMatchObject({ isSignedIn: true })
    expect(amplify.confirmSignIn).toHaveBeenCalledWith({ challengeResponse: '123456' })
  })

  it('starts setup with the secret and an otpauth link naming EdForge and the account', async () => {
    const getSetupUri = vi.fn(() => new URL('otpauth://totp/EdForge:a%40b.c?secret=ABC&issuer=EdForge'))
    amplify.setUpTOTP.mockResolvedValue({ sharedSecret: 'ABC', getSetupUri })
    await expect(startTotpSetup('a@b.c')).resolves.toEqual({ secret: 'ABC', setupUri: 'otpauth://totp/EdForge:a%40b.c?secret=ABC&issuer=EdForge' })
    expect(getSetupUri).toHaveBeenCalledWith('EdForge', 'a@b.c')
  })

  it('verifies the first code, then makes TOTP the preferred second step', async () => {
    amplify.verifyTOTPSetup.mockResolvedValue(undefined)
    amplify.updateMFAPreference.mockResolvedValue(undefined)
    await confirmTotpSetup('654321')
    expect(amplify.verifyTOTPSetup).toHaveBeenCalledWith({ code: '654321' })
    expect(amplify.updateMFAPreference).toHaveBeenCalledWith({ totp: 'PREFERRED' })
  })

  it('does not turn TOTP on when the first code is refused', async () => {
    amplify.verifyTOTPSetup.mockRejectedValue(Object.assign(new Error('bad'), { name: 'EnableSoftwareTokenMFAException' }))
    await expect(confirmTotpSetup('000000')).rejects.toThrow('bad')
    expect(amplify.updateMFAPreference).not.toHaveBeenCalled()
  })

  it('turns TOTP off', async () => {
    amplify.updateMFAPreference.mockResolvedValue(undefined)
    await disableTotp()
    expect(amplify.updateMFAPreference).toHaveBeenCalledWith({ totp: 'DISABLED' })
  })

  it('reads the preference, with nothing enabled when Cognito sends none', async () => {
    amplify.fetchMFAPreference.mockResolvedValueOnce({ enabled: ['TOTP'], preferred: 'TOTP' }).mockResolvedValueOnce({})
    await expect(getMfaPreference()).resolves.toEqual({ enabled: ['TOTP'], preferred: 'TOTP' })
    await expect(getMfaPreference()).resolves.toEqual({ enabled: [], preferred: undefined })
  })
})

describe('mfaCodeErrorOf', () => {
  const err = (name: string, message = '') => Object.assign(new Error(message), { name })

  it.each([
    ['CodeMismatchException', 'wrongCode'],
    ['EnableSoftwareTokenMFAException', 'wrongCode'],
    ['ExpiredCodeException', 'usedCode'],
    ['LimitExceededException', 'tooManyTries'],
    ['TooManyRequestsException', 'tooManyTries'],
    ['TooManyFailedAttemptsException', 'tooManyTries'],
  ])('%s is %s', (name, kind) => {
    expect(mfaCodeErrorOf(err(name))).toBe(kind)
  })

  it('reads an expired sign-in session as signInExpired, and other refusals as unknown', () => {
    expect(mfaCodeErrorOf(err('NotAuthorizedException', 'Invalid session for the user, session is expired.'))).toBe('signInExpired')
    expect(mfaCodeErrorOf(err('NotAuthorizedException', 'Incorrect username or password.'))).toBeUndefined()
    expect(mfaCodeErrorOf(new Error('network'))).toBeUndefined()
    expect(mfaCodeErrorOf(undefined)).toBeUndefined()
  })
})
