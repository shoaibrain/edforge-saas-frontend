import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { renderHook } from '@testing-library/react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { usePhoneClasses } from '../usePhoneClasses'

vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext({ user: { id: 'u1' } }) }
})
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('usePhoneClasses offline with nothing kept', () => {
  it('says the classes could not be read, never that there are none', () => {
    onlineManager.setOnline(false)
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => usePhoneClasses(), { wrapper })
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBe(true)
    onlineManager.setOnline(true)
  })
})
