// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Page } from '@playwright/test'
import { stillHeld, trackRequests } from './common'

function fakePage() {
  const on: Record<string, ((r: object) => void)[]> = {}
  const page = { on: (event: string, fn: (r: object) => void) => (on[event] ??= []).push(fn), waitForTimeout: async () => {} }
  const emit = (event: string, request: object) => on[event]?.forEach((fn) => fn(request))
  return { page: page as unknown as Page, emit }
}
const save = { url: () => 'http://localhost:3000/api/attendance', resourceType: () => 'fetch', method: () => 'POST' }

describe('a capture taken while the save is held', () => {
  it('passes while the request is still in flight', async () => {
    const { page, emit } = fakePage()
    trackRequests(page)
    emit('request', save)
    await expect(stillHeld(page)).resolves.toBeUndefined()
  })

  it('fails once nothing is in flight: the page is not saving', async () => {
    const { page, emit } = fakePage()
    trackRequests(page)
    emit('request', save)
    emit('requestfinished', save)
    await expect(stillHeld(page)).rejects.toThrow('no request is in flight')
  })
})
