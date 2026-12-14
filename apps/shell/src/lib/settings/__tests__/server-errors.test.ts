import { describe, expect, it } from 'vitest'
import en from '../../../../../../packages/i18n/src/locales/en/settings.json'
import ne from '../../../../../../packages/i18n/src/locales/ne/settings.json'
import { SERVER_ERROR_KEYS, serverErrorKey, serverErrorMessage } from '../server-errors'

const fail = (status: number | undefined, code?: string, message = 'Raw server text with IEMIS in it') =>
  status === undefined ? { message: 'Network Error' } : { response: { status, data: { statusCode: status, code, message } } }

describe('serverErrorKey', () => {
  it.each([
    ['LAST_TENANT_ADMIN', 409, 'lastAdmin'],
    ['SELF_DEACTIVATION_FORBIDDEN', 409, 'self'],
    ['EMAIL_IN_USE', 409, 'emailInUse'],
    ['DELEGATION_DENIED', 403, 'delegation'],
    ['VERSION_CONFLICT', 409, 'conflict'],
    ['SHORT_NAME_DUPLICATE', 409, 'shortNameTaken'],
    ['LEA_HAS_ACTIVE_SCHOOLS', 409, 'leaHasSchools'],
  ])('maps %s to its copy', (code, status, key) => {
    expect(serverErrorKey(fail(status, code))).toBe(key)
  })

  it.each([
    [403, 'refused'],
    [404, 'notFound'],
    [422, 'invalid'],
    [500, 'unreachable'],
    [429, 'unreachable'],
    [undefined, 'unreachable'],
  ])('falls back by status %s when the code is unknown', (status, key) => {
    expect(serverErrorKey(fail(status, 'SOMETHING_NEW'))).toBe(key)
  })
})

describe('serverErrorMessage', () => {
  it('never shows the server text', () => {
    const t = (key: string) => key
    expect(serverErrorMessage(fail(400, undefined), t)).toBe('serverErrors.invalid')
    expect(serverErrorMessage(fail(400, undefined), t)).not.toContain('IEMIS')
  })

  it('has English and Nepali copy for every key it can return', () => {
    const keys = new Set([...Object.values(SERVER_ERROR_KEYS), 'conflict', 'unreachable', 'failed', 'refused', 'notFound', 'invalid'])
    for (const key of keys) {
      expect((en.serverErrors as Record<string, string>)[key], `en ${key}`).toBeTruthy()
      expect((ne.serverErrors as Record<string, string>)[key], `ne ${key}`).toBeTruthy()
    }
  })
})
