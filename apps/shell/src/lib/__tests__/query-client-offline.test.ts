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

  // Pages that check for an error first would swap a loaded screen for it.
  it('keeps what was read, without an error', async () => {
    const queryFn = vi.fn().mockResolvedValueOnce(['Ethan']).mockRejectedValue(new Error('Network Error'))
    const options = { queryKey: ['students'], queryFn, retry: false, staleTime: 0 }
    await queryClient.fetchQuery(options)
    onlineManager.setOnline(false)
    const observer = new QueryObserver(queryClient, options)
    const stop = observer.subscribe(() => {})
    await queryClient.invalidateQueries({ queryKey: ['students'] }, { cancelRefetch: false }).catch(() => {})
    expect(observer.getCurrentResult()).toMatchObject({ status: 'success', isError: false, data: ['Ethan'] })
    expect(queryFn).toHaveBeenCalledTimes(1)
    stop()
  }, 2000)

  it('reads again when the connection returns', () => {
    expect(queryClient.getDefaultOptions().queries?.refetchOnReconnect).toBe(true)
  })

  // A held save would be sent by itself later; a save goes out when pressed, or fails then.
  it('sends a write when it is pressed, without holding it', () => {
    expect(queryClient.getDefaultOptions().mutations?.networkMode).toBe('always')
  })
})
