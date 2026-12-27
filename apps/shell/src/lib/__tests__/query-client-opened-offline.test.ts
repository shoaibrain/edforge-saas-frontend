import { QueryObserver, onlineManager } from '@tanstack/react-query'
import { afterAll, describe, expect, it, vi } from 'vitest'

// The page is opened with no connection: said before the app's client is made.
vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
vi.spyOn(console, 'error').mockImplementation(() => {})
const { queryClient } = await import('../query-client')

describe('a page opened with no connection', () => {
  afterAll(() => {
    queryClient.clear()
    queryClient.unmount()
    onlineManager.setOnline(true)
    vi.restoreAllMocks()
  })

  it('reads again what failed when the connection returns', async () => {
    queryClient.mount()
    const queryFn = vi.fn().mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue('NPR')
    const observer = new QueryObserver(queryClient, { queryKey: ['currency'], queryFn, retry: false })
    const stop = observer.subscribe(() => {})
    await vi.waitFor(() => expect(observer.getCurrentResult().isError).toBe(true))

    window.dispatchEvent(new Event('online'))

    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe('NPR'))
    stop()
  })
})
