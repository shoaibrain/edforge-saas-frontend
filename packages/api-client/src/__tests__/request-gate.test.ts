import { describe, expect, it, vi } from 'vitest'
import { createRequestGate } from '../request-gate'

const tick = () => new Promise((r) => setTimeout(r, 1))

describe('createRequestGate', () => {
  it('runs at most `max` tasks at once and runs them all', async () => {
    const gate = createRequestGate(4)
    let inFlight = 0
    let peak = 0
    const results = await Promise.all(
      Array.from({ length: 130 }, (_, i) =>
        gate(async () => {
          inFlight++
          peak = Math.max(peak, inFlight)
          await tick()
          inFlight--
          return i
        }),
      ),
    )
    expect(peak).toBe(4)
    expect(results).toEqual(Array.from({ length: 130 }, (_, i) => i))
  })

  it('a failed task frees its turn', async () => {
    const gate = createRequestGate(1)
    await expect(gate(async () => { throw new Error('boom') })).rejects.toThrow('boom')
    await expect(gate(async () => 'next')).resolves.toBe('next')
  })

  it('a task cancelled while it waits never calls the API', async () => {
    const gate = createRequestGate(1)
    let release!: () => void
    const first = gate(() => new Promise<void>((r) => { release = r }))
    const controller = new AbortController()
    const api = vi.fn(async () => 'x')
    const waiting = gate(api, controller.signal)
    await tick()
    controller.abort()
    release()
    await first
    await expect(waiting).rejects.toBeDefined()
    expect(api).not.toHaveBeenCalled()
    await expect(gate(async () => 'free')).resolves.toBe('free')
  })
})
