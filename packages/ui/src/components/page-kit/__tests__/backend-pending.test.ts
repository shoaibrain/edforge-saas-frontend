import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ info: vi.fn(() => 'id'), dismiss: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

import { createBackendPending } from '../backend-pending'

describe('createBackendPending', () => {
  beforeEach(() => {
    toast.info.mockClear()
    vi.spyOn(console, 'info').mockImplementation(() => {})
  })

  it('shows the translated toast and keeps endpoints in the console only', () => {
    const { backendPending } = createBackendPending<'POST /x (B4)'>()
    backendPending('Rebuild results', ['POST /x (B4)'], { everyClick: true, description: { title: 'Rebuild results: waiting on EdForge' } })
    expect(toast.info).toHaveBeenCalledWith('Rebuild results: waiting on EdForge', { description: undefined })
    expect(console.info).toHaveBeenCalledWith('[backend-pending] Rebuild results: POST /x (B4)')
  })

  it('answers every click when asked, and once per feature otherwise', () => {
    const { backendPending } = createBackendPending<'GET /y'>()
    backendPending('Ledger', ['GET /y'])
    backendPending('Ledger', ['GET /y'])
    expect(toast.info).toHaveBeenCalledTimes(1)
    backendPending('Retry', ['GET /y'], { everyClick: true })
    backendPending('Retry', ['GET /y'], { everyClick: true })
    expect(toast.info).toHaveBeenCalledTimes(3)
  })
})
