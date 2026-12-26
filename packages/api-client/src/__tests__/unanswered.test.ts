import { describe, expect, it } from 'vitest'
import { isUnansweredWrite } from '../errors'

const failed = (method: string, more: Record<string, unknown> = {}) => ({ isAxiosError: true, config: { method }, ...more })

describe('isUnansweredWrite', () => {
  it('is true for a write with no answer, a timeout included', () => {
    expect(isUnansweredWrite(failed('post'))).toBe(true)
    expect(isUnansweredWrite(failed('PATCH', { code: 'ECONNABORTED' }))).toBe(true)
  })

  it('is false once the server answered, for a read, for a cancel and for a fault in the app', () => {
    expect(isUnansweredWrite(failed('post', { response: { status: 500 } }))).toBe(false)
    expect(isUnansweredWrite(failed('get'))).toBe(false)
    expect(isUnansweredWrite(failed('put', { code: 'ERR_CANCELED' }))).toBe(false)
    expect(isUnansweredWrite(new Error('boom'))).toBe(false)
  })
})
