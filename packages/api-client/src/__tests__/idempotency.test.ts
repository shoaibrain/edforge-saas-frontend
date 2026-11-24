import { describe, expect, it } from 'vitest'
import { IdempotencyKeys, keepsIdempotencyKey } from '../idempotency'

const answered = (status: number) => ({ response: { status } })

describe('IdempotencyKeys', () => {
  it('gives a retry of the same body the same key, within the server length range', () => {
    const keys = new IdempotencyKeys()
    const key = keys.keyFor({ email: 'a', firstName: 'b' })
    expect(keys.keyFor({ email: 'a', firstName: 'b' })).toBe(key)
    expect(key.length).toBeGreaterThanOrEqual(16)
    expect(key.length).toBeLessThanOrEqual(64)
  })

  it('gives a changed body a new key', () => {
    const keys = new IdempotencyKeys()
    expect(keys.keyFor({ email: 'a' })).not.toBe(keys.keyFor({ email: 'b' }))
  })

  it('keeps the key while the request may still have run', () => {
    const keys = new IdempotencyKeys()
    const body = { email: 'a' }
    const key = keys.keyFor(body)
    keys.settle(body, new Error('Network Error'))
    expect(keys.keyFor(body)).toBe(key)
    keys.settle(body, answered(504))
    expect(keys.keyFor(body)).toBe(key)
    keys.settle(body, answered(502))
    expect(keys.keyFor(body)).toBe(key)
  })

  it.each([400, 409, 500])('drops the key after a %i answer', (status) => {
    const keys = new IdempotencyKeys()
    const body = { email: 'a' }
    const key = keys.keyFor(body)
    keys.settle(body, answered(status))
    expect(keys.keyFor(body)).not.toBe(key)
  })

  it('drops the key after success', () => {
    const keys = new IdempotencyKeys()
    const body = { email: 'a' }
    const key = keys.keyFor(body)
    keys.settle(body)
    expect(keys.keyFor(body)).not.toBe(key)
  })
})

describe('keepsIdempotencyKey', () => {
  it('is true only without an answer or when the gateway gave up', () => {
    expect(keepsIdempotencyKey(new Error('timeout'))).toBe(true)
    expect(keepsIdempotencyKey(answered(502))).toBe(true)
    expect(keepsIdempotencyKey(answered(504))).toBe(true)
    expect(keepsIdempotencyKey(answered(503))).toBe(false)
    expect(keepsIdempotencyKey(answered(409))).toBe(false)
  })
})
