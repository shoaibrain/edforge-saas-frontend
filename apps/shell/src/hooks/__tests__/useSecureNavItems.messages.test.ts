/** Messages stays out of the menu until the server says something in it is on for the school. */
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const on = vi.hoisted(() => new Set<string>())
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<object>()), useFeatureSwitches: () => ({ status: 'ready', isOn: (key: string) => on.has(key) }) }))
vi.mock('../../stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: { id: 'u', globalRole: 'TenantAdmin', assignments: {} } }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 'school-hill' }) }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true, useAcadFlag: () => false }))

import { MessageSquare } from 'lucide-react'
import { useSecureNavItems } from '../useSecureNavItems'

const item = { id: 'messages', label: 'Messages', icon: MessageSquare, href: '/messages', requiresAnySwitch: ['acadConversations', 'acadSystemMessages'] as const }
const shown = () => {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return renderHook(() => useSecureNavItems([item]), { wrapper }).result.current.length === 1
}

describe('the Messages place', () => {
  it('is not drawn while conversations and school messages are both off', () => {
    on.clear()
    expect(shown()).toBe(false)
  })

  it.each(['acadConversations', 'acadSystemMessages'])('is drawn once %s is on', (key) => {
    on.clear()
    on.add(key)
    expect(shown()).toBe(true)
  })
})
