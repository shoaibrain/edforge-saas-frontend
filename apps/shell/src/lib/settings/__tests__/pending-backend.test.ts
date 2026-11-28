import { afterEach, describe, expect, it, vi } from 'vitest'
import { PENDING_BACKEND, notePendingBackend, resetPendingBackendForTest } from '../pending-backend'

afterEach(() => {
  resetPendingBackendForTest()
  vi.restoreAllMocks()
})

describe('pending-backend', () => {
  it('logs the endpoint a waiting control needs, once per page load', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    notePendingBackend('BA5')
    notePendingBackend('BA5')
    expect(info).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledWith(`[pending-backend] BA5: ${PENDING_BACKEND.BA5}`)
  })

  it('names the endpoint only: one string argument, no payload', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    notePendingBackend('BA4')
    expect(info.mock.calls[0]).toHaveLength(1)
    expect(typeof info.mock.calls[0][0]).toBe('string')
  })

  it('covers BA1 to BA5', () => {
    expect(Object.keys(PENDING_BACKEND)).toEqual(['BA1', 'BA2', 'BA3', 'BA4', 'BA5'])
  })
})
