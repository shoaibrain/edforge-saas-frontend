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
