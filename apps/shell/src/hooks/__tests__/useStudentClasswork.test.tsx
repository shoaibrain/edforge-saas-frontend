/**
 * Route-shape guard for the portal classwork hook. The academics service serves
 * section classwork at `GET /academics/classwork?sectionId=&schoolId=`; there is
 * no `/academics/sections/{id}/classwork` route.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('../../lib/api', () => ({
  apiGet: vi.fn(),
}))

import { apiGet } from '../../lib/api'
import { PortalRoleProvider } from '../../lib/portal-role'
import { fetchSectionClasswork, useStudentClasswork } from '../useStudentClasswork'

const SECTION_ID = '11111111-1111-4111-8111-111111111111'
const SCHOOL_ID = '22222222-2222-4222-8222-222222222222'

function item(overrides: Record<string, unknown>) {
  return {
    itemId: '33333333-3333-4333-8333-333333333333',
    sectionId: SECTION_ID,
    schoolId: SCHOOL_ID,
    type: 'assignment',
    title: 'Essay',
    sortOrder: 0,
    status: 'published',
    possiblePoints: 10,
    dueDate: '2026-11-25',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    createdBy: 'teacher',
    ...overrides,
  }
}

const mockedGet = apiGet as unknown as ReturnType<typeof vi.fn>

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

function studentPortal({ children }: { children: ReactNode }) {
  return wrapper({ children: <PortalRoleProvider value="Student">{children}</PortalRoleProvider> })
}

describe('portal classwork route shape', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedGet.mockResolvedValue({ sectionId: SECTION_ID, topics: [], items: [] })
  })

  it('GETs /academics/classwork with sectionId and schoolId as query params', async () => {
    await fetchSectionClasswork(SECTION_ID, SCHOOL_ID)

    expect(mockedGet).toHaveBeenCalledTimes(1)
    const [url, params] = mockedGet.mock.calls[0]
    expect(url).toBe('/academics/classwork')
    expect(params).toEqual({ sectionId: SECTION_ID, schoolId: SCHOOL_ID })
    expect(url).not.toMatch(/\/sections\//)
  })

  it('maps published items and leaves out drafts and scheduled items', async () => {
    mockedGet.mockResolvedValue({
      sectionId: SECTION_ID,
      topics: [],
      items: [
        item({}),
        item({ itemId: '44444444-4444-4444-8444-444444444444', status: 'draft', title: 'Draft' }),
        item({ itemId: '55555555-5555-4555-8555-555555555555', status: 'scheduled', title: 'Later' }),
      ],
    })

    const result = await fetchSectionClasswork(SECTION_ID, SCHOOL_ID)

    expect(result).toEqual([
      expect.objectContaining({
        id: '33333333-3333-4333-8333-333333333333',
        sectionId: SECTION_ID,
        title: 'Essay',
        pointsPossible: 10,
        dueDate: '2026-11-25',
      }),
    ])
  })

  it('does not call the API until a school is known', async () => {
    const { result, rerender } = renderHook(
      ({ schoolId }: { schoolId: string | undefined }) => useStudentClasswork([SECTION_ID], schoolId),
      { wrapper, initialProps: { schoolId: undefined } },
    )

    expect(mockedGet).not.toHaveBeenCalled()

    rerender({ schoolId: SCHOOL_ID })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(mockedGet).toHaveBeenCalledWith('/academics/classwork', { sectionId: SECTION_ID, schoolId: SCHOOL_ID }, undefined)
  })

  it('acts in the portal role inside a portal', async () => {
    const { result } = renderHook(() => useStudentClasswork([SECTION_ID], SCHOOL_ID), { wrapper: studentPortal })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(mockedGet).toHaveBeenCalledWith(
      '/academics/classwork',
      { sectionId: SECTION_ID, schoolId: SCHOOL_ID },
      { meta: { roleContext: 'Student' } },
    )
  })
})
