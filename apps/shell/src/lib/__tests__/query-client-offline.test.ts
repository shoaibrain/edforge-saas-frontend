import { QueryObserver, onlineManager } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '../query-client'

describe('a read with no connection', () => {
  afterEach(() => {
    onlineManager.setOnline(true)
    queryClient.clear()
    vi.restoreAllMocks()
  })

  // A waiting read is neither loading nor failed, so a list draws "none yet" over a full school.
  it('fails, so a list can say it could not load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    onlineManager.setOnline(false)
    const observer = new QueryObserver(queryClient, { queryKey: ['students'], queryFn: () => Promise.reject(new Error('Network Error')), retry: false })
    const stop = observer.subscribe(() => {})
    await vi.waitFor(() => expect(observer.getCurrentResult().isError).toBe(true))
    expect(observer.getCurrentResult().fetchStatus).toBe('idle')
    stop()
  })

  it('reads again when the connection returns', () => {
    expect(queryClient.getDefaultOptions().queries?.refetchOnReconnect).toBe(true)
  })

  it('leaves writes waiting for the connection', () => {
    expect(queryClient.getDefaultOptions().mutations).toBeUndefined()
  })
})
