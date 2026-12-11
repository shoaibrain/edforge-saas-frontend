import { describe, it, expect } from 'vitest'
import { readApiError, isCode } from '../errors'

const wire = (status: number, data: unknown) => ({ message: 'Request failed with status code ' + status, response: { status, data } })

describe('readApiError', () => {
  it('reads the domain code and the top-level payload, not errorCode', () => {
    const err = wire(409, { statusCode: 409, errorCode: 'CONFLICT', code: 'INVALID_EMPLOYMENT_TRANSITION', message: 'Not allowed', allowed: ['active'], timestamp: 't', requestId: 'r', path: '/x' })
    expect(readApiError(err)).toEqual({ status: 409, code: 'INVALID_EMPLOYMENT_TRANSITION', message: 'Not allowed', payload: { allowed: ['active'] } })
    expect(isCode(err, 'SCHEDULED_TRANSITION_PENDING', 'INVALID_EMPLOYMENT_TRANSITION')).toBe(true)
  })

  it('keeps the server message for a 409 with no code', () => {
    const info = readApiError(wire(409, { statusCode: 409, errorCode: 'CONFLICT', message: 'Cannot change your own role' }))
    expect(info.code).toBeUndefined()
    expect(info.message).toBe('Cannot change your own role')
  })

  it('falls back to the transport message for a network error', () => {
    expect(readApiError(new Error('Network Error'))).toEqual({ status: undefined, code: undefined, message: 'Network Error', payload: {} })
    expect(isCode(new Error('x'), 'ANY')).toBe(false)
  })
})

import { vi } from 'vitest'
import { retrySingleHolder, singleHolderMessageKey } from '../errors'

const holder = (code: string) => ({ response: { status: 409, data: { code, message: code } } })

describe('retrySingleHolder', () => {
  it('retries a contended write once', async () => {
    const write = vi.fn().mockRejectedValueOnce(holder('SINGLE_HOLDER_CONTENDED')).mockResolvedValueOnce('ok')
    await expect(retrySingleHolder(write)).resolves.toBe('ok')
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('gives up after the second contention and does not retry other errors', async () => {
    const twice = vi.fn().mockRejectedValue(holder('SINGLE_HOLDER_CONTENDED'))
    await expect(retrySingleHolder(twice)).rejects.toEqual(holder('SINGLE_HOLDER_CONTENDED'))
    expect(twice).toHaveBeenCalledTimes(2)
    const other = vi.fn().mockRejectedValue(holder('SINGLE_HOLDER_TOO_MANY'))
    await expect(retrySingleHolder(other)).rejects.toBeTruthy()
    expect(other).toHaveBeenCalledTimes(1)
    expect(singleHolderMessageKey(holder('SINGLE_HOLDER_TOO_MANY'))).toBe('holder.tooMany')
    expect(singleHolderMessageKey(holder('SINGLE_HOLDER_CONTENDED'))).toBe('holder.contended')
    expect(singleHolderMessageKey(holder('OTHER'))).toBeUndefined()
  })
})

import { isRefusal, retryTransient } from '../errors'

const refused = wire(403, { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Insufficient permissions', timestamp: 't', requestId: 'r', path: '/x' })

describe('retryTransient', () => {
  const retry = retryTransient(2)

  it('never retries a refusal or another 4xx', () => {
    expect(retry(0, refused)).toBe(false)
    expect(retry(0, wire(400, { message: 'Bad' }))).toBe(false)
    expect(retry(0, wire(404, { message: 'Missing' }))).toBe(false)
  })

  it('retries a timeout, a rate limit, a 5xx and a dropped connection, up to the limit', () => {
    expect(retry(0, wire(408, {}))).toBe(true)
    expect(retry(1, wire(429, {}))).toBe(true)
    expect(retry(0, wire(503, {}))).toBe(true)
    expect(retry(0, new Error('Network Error'))).toBe(true)
    expect(retry(2, wire(503, {}))).toBe(false)
  })
})

describe('isRefusal', () => {
  it('is a 403 and nothing else', () => {
    expect(isRefusal(refused)).toBe(true)
    expect(isRefusal(wire(401, {}))).toBe(false)
    expect(isRefusal(new Error('Network Error'))).toBe(false)
  })
})

import { readDomainCode, DOMAIN_ERROR_CODES } from '../errors'

describe('readDomainCode', () => {
  it('returns code first, even when errorCode is a domain code', () => {
    expect(readDomainCode(wire(409, { code: 'BELL_GRADE_CONFLICT', errorCode: 'NO_CURRENT_AY' }))).toBe('BELL_GRADE_CONFLICT')
  })

  it.each(DOMAIN_ERROR_CODES)('returns the allow-listed errorCode %s', (errorCode) => {
    expect(readDomainCode(wire(409, { errorCode, message: 'x' }))).toBe(errorCode)
  })

  it.each(['Conflict', 'BAD_REQUEST', 'CONFLICT', 'NOT_FOUND'])('never returns the HTTP status name %s', (errorCode) => {
    expect(readDomainCode(wire(409, { errorCode, message: 'x' }))).toBeNull()
  })

  it('returns null for a network error', () => {
    expect(readDomainCode(new Error('Network Error'))).toBeNull()
    expect(readDomainCode(undefined)).toBeNull()
  })
})
