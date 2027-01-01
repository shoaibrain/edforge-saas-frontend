/**
 * The grade pickers read the school's grades from the shell's boot school
 * list when its row names them, so a finance page makes no second read of
 * the school. A row without grades (the list has no gradeRange) still reads
 * the school's own record.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const h = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@edforge/api-client', () => ({ apiGet: h.get }))

import { listedSchool, useSchoolGradeOptions } from '../useSchoolGradeOptions'

const wrap = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

beforeEach(() => {
  h.get.mockReset()
  h.get.mockResolvedValue({ schoolId: 'sch-1', gradeRange: { start: '1', end: '3' } })
})

describe('useSchoolGradeOptions', () => {
  it('takes the grades from the boot school list and reads nothing', () => {
    const qc = client()
    qc.setQueryData(['schools', 'ten-1'], [{ id: 'sch-1', enabledGradeLevels: ['1', '2', 'LKG'] }])
    const { result } = renderHook(() => useSchoolGradeOptions('sch-1'), { wrapper: wrap(qc) })
    expect(result.current.gradeCodes).toEqual(['LKG', '1', '2'])
    expect(result.current.source).toBe('enabledGradeLevels')
    expect(h.get).not.toHaveBeenCalled()
    // The shared school entry is not seeded with the partial row.
    expect(qc.getQueryData(['school', 'sch-1'])).toBeUndefined()
  })

  it('keeps a kindergarten school\'s PK and K', () => {
    const qc = client()
    qc.setQueryData(['schools', 'ten-1'], [{ id: 'sch-1', enabledGradeLevels: ['1', 'K', 'PK'] }])
    const { result } = renderHook(() => useSchoolGradeOptions('sch-1'), { wrapper: wrap(qc) })
    expect(result.current.gradeCodes).toEqual(['PK', 'K', '1'])
  })

  it("reads the school's record when the list row names no grades", async () => {
    const qc = client()
    qc.setQueryData(['schools', 'ten-1'], [{ id: 'sch-1' }])
    const { result } = renderHook(() => useSchoolGradeOptions('sch-1'), { wrapper: wrap(qc) })
    await waitFor(() => expect(result.current.source).toBe('gradeRange'))
    expect(h.get).toHaveBeenCalledWith('/schools/sch-1')
    expect(result.current.gradeCodes).toEqual(['1', '2', '3'])
  })

  it('prefers the school record already in the cache over the list row', () => {
    const qc = client()
    qc.setQueryData(['schools', 'ten-1'], [{ id: 'sch-1', enabledGradeLevels: ['1'] }])
    qc.setQueryData(['school', 'sch-1', 'grades'], { schoolId: 'sch-1', enabledGradeLevels: ['1', '2'] })
    const { result } = renderHook(() => useSchoolGradeOptions('sch-1'), { wrapper: wrap(qc) })
    expect(result.current.gradeCodes).toEqual(['1', '2'])
  })
})

describe('listedSchool', () => {
  it('finds the row by id or schoolId, and nothing for another school', () => {
    const qc = client()
    qc.setQueryData(['schools', 'ten-1'], [{ schoolId: 'sch-2', enabledGradeLevels: [5] }])
    expect(listedSchool(qc, 'sch-2')?.school.enabledGradeLevels).toEqual(['5'])
    expect(listedSchool(qc, 'sch-9')).toBeUndefined()
    expect(listedSchool(qc, null)).toBeUndefined()
  })
})
