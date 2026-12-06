/**
 * EXM-4: exam history names who acted. Staff resolve from the school's staff
 * list; a tenant or org admin who is not staff resolves through the identity
 * display-name lookup (as finance's audit lines do), not "a staff member".
 */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const STAFF_USER = '11111111-1111-4111-8111-111111111111'
const ADMIN_USER = '22222222-2222-4222-8222-222222222222'
const UNKNOWN_USER = '33333333-3333-4333-8333-333333333333'

const academicsGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ api: {}, apiGet: academicsGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const identityGet = vi.hoisted(() => vi.fn())
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<Record<string, unknown>>()), apiGet: identityGet }))

import { useStaffNames } from '../useStaff'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('useStaffNames', () => {
  it('names staff from the staff list and an admin from the identity lookup', async () => {
    academicsGet.mockResolvedValue({ items: [{ staffId: 's1', userId: STAFF_USER, firstName: 'Teacher', lastSurname: 'One' }] })
    identityGet.mockImplementation(async (url: string) =>
      url === `/users/${ADMIN_USER}/display-name` ? { userId: ADMIN_USER, displayName: 'Tenant Admin' } : { userId: UNKNOWN_USER, displayName: null },
    )
    const { result } = renderHook(() => useStaffNames('school-1', 'a staff member', true, [STAFF_USER, ADMIN_USER, UNKNOWN_USER]), { wrapper })
    await waitFor(() => expect(result.current(ADMIN_USER)).toBe('Tenant Admin'))
    expect(result.current(STAFF_USER)).toBe('Teacher One')
    expect(result.current(UNKNOWN_USER)).toBe('a staff member')
    expect(result.current(undefined)).toBe('a staff member')
    // Staff already named by the list are not looked up again.
    expect(identityGet.mock.calls.map(([url]) => url)).not.toContain(`/users/${STAFF_USER}/display-name`)
  })
})
