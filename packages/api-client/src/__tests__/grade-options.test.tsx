/**
 * The grades a school teaches. Resolution order being asserted:
 *   1. school.enabledGradeLevels populated → use it
 *   2. else school.gradeRange → derive via getGradeLevelsInRange
 *   3. else → full 20-code catalog
 */

import { createElement, type ReactNode } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { GRADE_LEVEL_OPTIONS } from '@aibrains/shared-types'

vi.mock('../index', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../index'
import { schoolProfileKey, useSchoolEnabledGradeOptions } from '../school-reads'

const apiGetMock = apiGet as unknown as ReturnType<typeof vi.fn>

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return createElement(QueryClientProvider, { client }, children)
}

async function render(profile: unknown) {
  apiGetMock.mockResolvedValue(profile)
  const hook = renderHook(() => useSchoolEnabledGradeOptions('s1'), { wrapper })
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false))
  return hook.result
}

describe('useSchoolEnabledGradeOptions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('reads the school record under the shared profile key', async () => {
    await render({ schoolId: 's1', enabledGradeLevels: ['1'] })
    expect(apiGetMock).toHaveBeenCalledWith('/schools/s1')
    expect(schoolProfileKey('s1')).toEqual(['school', 'profile', 's1'])
  })

  it('returns enabledGradeLevels subset (in catalog order) when populated', async () => {
    const result = await render({ schoolId: 's1', enabledGradeLevels: ['1', 'PG', 'LKG', 'NUR'] })

    expect(result.current.source).toBe('enabledGradeLevels')
    expect(result.current.options.map((o) => o.value)).toEqual(['PG', 'NUR', 'LKG', '1'])
  })

  it('passes the school’s own grade names through as saved', async () => {
    const labels = { NUR: { 'ne-NP': 'नर्सरी' } }
    const result = await render({ schoolId: 's1', enabledGradeLevels: ['NUR'], gradeLevelLabels: labels })

    expect(result.current.labels).toEqual(labels)
  })

  it('falls back to gradeRange-derived options when enabledGradeLevels is empty', async () => {
    const result = await render({ schoolId: 's1', enabledGradeLevels: [], gradeRange: { start: '1', end: '5' } })

    expect(result.current.source).toBe('gradeRange')
    expect(result.current.options.map((o) => o.value)).toEqual(['1', '2', '3', '4', '5'])
  })

  it('falls back to gradeRange-derived options when enabledGradeLevels is missing entirely', async () => {
    const result = await render({ schoolId: 's1', gradeRange: { start: 'PK', end: 'K' } })

    expect(result.current.source).toBe('gradeRange')
    expect(result.current.options.map((o) => o.value)).toEqual(['PK', 'K'])
  })

  it('falls back to the full catalog when both enabledGradeLevels and gradeRange are missing', async () => {
    const result = await render({ schoolId: 's1' })

    expect(result.current.source).toBe('fallback')
    expect(result.current.options).toEqual(GRADE_LEVEL_OPTIONS)
  })

  it('falls back to the full catalog when no profile has loaded yet', () => {
    apiGetMock.mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(() => useSchoolEnabledGradeOptions('s1'), { wrapper })

    expect(result.current.isLoading).toBe(true)
    expect(result.current.source).toBe('fallback')
    expect(result.current.options).toEqual(GRADE_LEVEL_OPTIONS)
  })

  it('says the school did not answer, so nothing saves from the stand-in list', async () => {
    apiGetMock.mockRejectedValue(new Error('500'))
    const { result } = renderHook(() => useSchoolEnabledGradeOptions('s1'), { wrapper })

    await waitFor(() => expect(result.current.failed).toBe(true))
  })

  it('does not read without a school', () => {
    const { result } = renderHook(() => useSchoolEnabledGradeOptions(null), { wrapper })

    expect(apiGetMock).not.toHaveBeenCalled()
    expect(result.current.source).toBe('fallback')
  })

  it('ignores enabledGradeLevels codes that are not in the catalog (defensive)', async () => {
    const result = await render({ schoolId: 's1', enabledGradeLevels: ['1', 'NOT_A_REAL_CODE', '2'] })

    expect(result.current.options.map((o) => o.value)).toEqual(['1', '2'])
  })

  it('falls back to full catalog when enabledGradeLevels contains ONLY unknown codes', async () => {
    const result = await render({ schoolId: 's1', enabledGradeLevels: ['NOT_REAL', 'ALSO_NOT_REAL'] })

    expect(result.current.options).toEqual(GRADE_LEVEL_OPTIONS)
  })

  it('coerces non-string enabledGradeLevels members to strings (defense at the API boundary)', async () => {
    const result = await render({ schoolId: 's1', enabledGradeLevels: [1, 2, 3] })

    expect(result.current.options.map((o) => o.value)).toEqual(['1', '2', '3'])
  })
})
