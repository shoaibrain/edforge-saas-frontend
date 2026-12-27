/**
 * A save pressed with no connection fails there and then and says so. It is never held
 * to send by itself later.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClientProvider, onlineManager, useMutation } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const toast = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@edforge/i18n', () => ({ i18n: { t: (key: string) => key } }))

import { queryClient } from '../query-client'

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

function connection(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  onlineManager.setOnline(online)
}

afterEach(() => {
  connection(true)
  vi.restoreAllMocks()
  toast.error.mockReset()
  queryClient.clear()
})

describe('a save pressed with no connection', () => {
  it('fails at once, says a connection is needed, and nothing goes out on reconnect', async () => {
    queryClient.mount()
    const send = vi.fn().mockRejectedValue(new Error('Network Error'))
    const { result } = renderHook(() => useMutation({ mutationFn: send }), { wrapper })
    connection(false)

    act(() => result.current.mutate())
    await tick()
    expect(result.current.isError).toBe(true)
    expect(result.current.isPaused).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('common:needsConnection', { id: 'needs-connection' })

    connection(true)
    await tick()
    expect(send).toHaveBeenCalledTimes(1)
    queryClient.unmount()
  })

  it('says nothing about the connection when there is one', async () => {
    const send = vi.fn().mockRejectedValue(new Error('refused'))
    const { result } = renderHook(() => useMutation({ mutationFn: send }), { wrapper })
    act(() => result.current.mutate())
    await tick()
    expect(result.current.isError).toBe(true)
    expect(toast.error).not.toHaveBeenCalled()
  })
})
