/** The account circle, menu and settings row read the API's 96px copy of the photo (A-1, edforge#2200 decision 6). */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const USER = '3f2a1b0c-1111-4222-8333-444455556666'
const read = vi.hoisted(() => vi.fn((_path: string | null | undefined) => 'blob:photo' as string | null))

vi.mock('../../stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: { id: USER } }) }))
vi.mock('../../services/users.service', () => ({
  usersService: { getUser: async () => ({ userId: USER, photoUrl: `/users/${USER}/photo?v=7`, photoVersion: '7' }) },
}))
vi.mock('@edforge/api-client/photos', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useApiImage: (path: string | null | undefined) => read(path),
}))

import { useCurrentUserAvatar } from '../useCurrentUserAvatar'

describe('useCurrentUserAvatar', () => {
  it('reads the 96px copy of the signed-in person’s photo', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useCurrentUserAvatar(), { wrapper })
    await waitFor(() => expect(result.current).toBe('blob:photo'))
    expect(read).toHaveBeenLastCalledWith(`/users/${USER}/photo?v=7&size=96`)
  })
})
