/**
 * S1-12: a throttled read waits for Retry-After and tries again, at most
 * twice, with jitter; a write is never sent twice on its own; after the cap
 * the app says EdForge is busy.
 */
import { describe, expect, it, vi } from 'vitest'
import axios, { type AxiosAdapter } from 'axios'
import { API_BUSY_EVENT, installRateLimitBackoff, isApiBusyError, retryAfterMs } from '../rate-limit'
import { retryTransient } from '../errors'

function throttled(config: Parameters<AxiosAdapter>[0], retryAfter?: string) {
  return Promise.reject(
    Object.assign(new Error('status 429'), {
      config,
      response: { status: 429, data: { message: 'Too Many Requests' }, headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter }, config },
    }),
  )
}

function client(answers: Array<'429' | 'ok'>, retryAfter?: string) {
  const sleep = vi.fn(async () => undefined)
  const onBusy = vi.fn()
  const calls: string[] = []
  const instance = axios.create()
  installRateLimitBackoff(instance, { sleep, random: () => 0.5, onBusy })
  const adapter: AxiosAdapter = async (config) => {
    calls.push(`${config.method?.toUpperCase()} ${config.url}`)
    const next = answers.shift() ?? 'ok'
    if (next === '429') return throttled(config, retryAfter)
    return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config }
  }
  instance.defaults.adapter = adapter
  return { instance, sleep, onBusy, calls }
}

describe('retryAfterMs', () => {
  it('reads seconds or an HTTP date, waits a second without one, and caps the wait at 10 s', () => {
    expect(retryAfterMs('3')).toBe(3000)
    expect(retryAfterMs('0.5')).toBe(500)
    expect(retryAfterMs(undefined)).toBe(1000)
    expect(retryAfterMs('soon')).toBe(1000)
    expect(retryAfterMs('120')).toBe(10_000)
    const now = Date.parse('2026-12-06T08:00:00Z')
    expect(retryAfterMs('Sun, 06 Dec 2026 08:00:04 GMT', now)).toBe(4000)
    expect(retryAfterMs('Sun, 06 Dec 2026 07:59:00 GMT', now)).toBe(0)
  })
})

describe('installRateLimitBackoff', () => {
  it('tries a throttled GET again after Retry-After, with jitter', async () => {
    const { instance, sleep, onBusy, calls } = client(['429', 'ok'], '2')
    const res = await instance.get('/academics/students')
    expect(res.data).toEqual({ ok: true })
    expect(calls).toEqual(['GET /academics/students', 'GET /academics/students'])
    // 2 s from the header, plus a quarter of it times the jitter (0.5).
    expect(sleep).toHaveBeenCalledWith(2250)
    expect(onBusy).not.toHaveBeenCalled()
  })

  it('does not wait or ask again when the hosting check answers 429', async () => {
    const { instance, sleep, onBusy } = client([])
    const send = vi.fn<AxiosAdapter>((config) =>
      Promise.reject(Object.assign(new Error('status 429'), { config, response: { status: 429, data: '', headers: { 'x-vercel-mitigated': 'challenge' }, config } })),
    )
    await instance.get('/x', { adapter: send }).catch(() => undefined)
    expect(send).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
    expect(onBusy).not.toHaveBeenCalled()
  })

  it('stops after two retries and says EdForge is busy', async () => {
    const { instance, sleep, onBusy, calls } = client(['429', '429', '429', 'ok'])
    const err = await instance.get('/finance/invoices').catch((e: unknown) => e)
    expect(calls).toHaveLength(3)
    expect(sleep).toHaveBeenCalledTimes(2)
    expect(isApiBusyError(err)).toBe(true)
    expect(onBusy).toHaveBeenCalledTimes(1)
    // React Query does not pile on another round.
    expect(retryTransient(1)(0, err)).toBe(false)
  })

  it('never sends a throttled write twice, and says EdForge is busy', async () => {
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      const { instance, sleep, onBusy, calls } = client(['429', 'ok'], '1')
      const err = await instance.request({ method, url: '/finance/payments', data: { amount: 100 } }).catch((e: unknown) => e)
      expect(calls).toEqual([`${method.toUpperCase()} /finance/payments`])
      expect(sleep).not.toHaveBeenCalled()
      expect(isApiBusyError(err)).toBe(true)
      expect(onBusy).toHaveBeenCalledTimes(1)
    }
  })

  it('leaves other errors alone', async () => {
    const instance = axios.create()
    const onBusy = vi.fn()
    installRateLimitBackoff(instance, { sleep: async () => undefined, onBusy })
    const error = Object.assign(new Error('status 503'), { response: { status: 503 } })
    instance.defaults.adapter = async (config) => Promise.reject(Object.assign(error, { config }))
    await expect(instance.get('/x')).rejects.toBe(error)
    expect(isApiBusyError(error)).toBe(false)
    expect(onBusy).not.toHaveBeenCalled()
  })

  it('announces busy on the window by default, for the shell to show', async () => {
    const heard = vi.fn()
    window.addEventListener(API_BUSY_EVENT, heard)
    const instance = axios.create()
    installRateLimitBackoff(instance, { sleep: async () => undefined })
    instance.defaults.adapter = async (config) => throttled(config)
    await instance.post('/x').catch(() => undefined)
    window.removeEventListener(API_BUSY_EVENT, heard)
    expect(heard).toHaveBeenCalledTimes(1)
  })
})
