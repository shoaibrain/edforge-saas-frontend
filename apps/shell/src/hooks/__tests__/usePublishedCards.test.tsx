/** The family's report card read: published cards only, and a refusal is not a failure. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePublishedCards } from '../usePortalScores'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiGet }))
vi.mock('../../lib/portal-role', () => ({ usePortalRequest: () => undefined }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => false }))

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
const read = () => renderHook(() => usePublishedCards('child', 'school'), { wrapper })

beforeEach(() => { apiGet.mockReset() })

describe('usePublishedCards', () => {
  it('asks only for that child’s published cards', async () => {
    apiGet.mockResolvedValue({ items: [] })
    const { result } = read()
    await waitFor(() => expect(result.current.data).toEqual({ items: [] }))
    expect(apiGet).toHaveBeenCalledWith('/academics/result-cards', { schoolId: 'school', studentId: 'child', status: 'published' }, undefined)
  })

  it('answers null, not an error, when the school has not opened them', async () => {
    apiGet.mockRejectedValue({ response: { status: 403 } })
    const { result } = read()
    await waitFor(() => expect(result.current.data).toBeNull())
    expect(result.current.isError).toBe(false)
  })

  it('fails on a reply with no list, rather than reading it as none', async () => {
    apiGet.mockResolvedValue({})
    const { result } = read()
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('fails on any other error', async () => {
    apiGet.mockRejectedValue({ response: { status: 503 } })
    const { result } = read()
    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
