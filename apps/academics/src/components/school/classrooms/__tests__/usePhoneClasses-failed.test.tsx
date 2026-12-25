/** A teacher's list that couldn't be read is a failed list, never "no classes are yours". */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { usePhoneClasses } from '../usePhoneClasses'

vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext({ user: { id: 'u1' } }) }
})
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../services/staff.service', async (orig) => ({
  ...(await orig<object>()),
  getOwnStaffId: () => Promise.reject(new Error('unavailable')),
}))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: () => new Promise(() => {}), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

const read = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(() => usePhoneClasses(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })
}

describe("a teacher's classes", () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => onlineManager.setOnline(true))

  it('fail when their own staff record cannot be read', async () => {
    const { result } = read()
    await waitFor(() => expect(result.current.error).toBe(true))
  })

  it('fail offline with nothing read yet', async () => {
    onlineManager.setOnline(false)
    const { result } = read()
    await waitFor(() => expect(result.current.error).toBe(true))
  })
})
