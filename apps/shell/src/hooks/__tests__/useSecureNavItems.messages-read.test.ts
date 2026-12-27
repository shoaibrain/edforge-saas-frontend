/** The menu's switch read: never waited for, asked once, and Messages hidden unless it says on. */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<object>()), apiGet }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'u', globalRole: 'TenantAdmin', assignments: {} } }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 'school-hill' }) }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true, useAcadFlag: () => false }))

import { MessageSquare } from 'lucide-react'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useSecureNavItems } from '../useSecureNavItems'

const item = { id: 'messages', label: 'Messages', icon: MessageSquare, href: '/messages', requiresAnySwitch: ['acadConversations', 'acadSystemMessages'] as const }

function menu() {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  // Two readers, as the frame and a page are.
  return renderHook(() => ({ items: useSecureNavItems([item]), page: useFeatureSwitches() }), { wrapper })
}

describe('the menu’s switch read', () => {
  it('draws the menu without waiting, with Messages left out', () => {
    apiGet.mockReset().mockReturnValue(new Promise(() => {}))
    expect(menu().result.current.items).toEqual([])
  })

  it('keeps Messages hidden when the read fails', async () => {
    apiGet.mockReset().mockRejectedValue(new Error('no answer'))
    const { result } = menu()
    await waitFor(() => expect(result.current.page.status).toBe('error'))
    expect(result.current.items).toEqual([])
  })

  it('is one request for the menu and the page together', async () => {
    apiGet.mockReset().mockResolvedValue({ featureSwitches: { acadConversations: true } })
    const { result } = menu()
    await waitFor(() => expect(result.current.items).toHaveLength(1))
    expect(apiGet).toHaveBeenCalledTimes(1)
  })
})
