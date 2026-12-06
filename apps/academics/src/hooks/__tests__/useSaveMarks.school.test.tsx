/** R3 (#779 re-test): changing a saved mark names the school, as the score API requires. */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const { apiPatch } = vi.hoisted(() => ({ apiPatch: vi.fn(async () => ({})) }))
vi.mock('../../lib/api', async () => ({ ...(await vi.importActual<object>('../../lib/api')), apiPatch }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))

import { useSaveMarks } from '../useExamScores'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('useSaveMarks: a changed saved mark', () => {
  it('sends one PATCH with the school named, for a new mark over a saved Not taking', async () => {
    const { result } = renderHook(() => useSaveMarks('exam 1', 'school/1'), { wrapper })
    let out: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      out = await result.current.save({ examCourseId: 'p1', creates: [], patches: [{ scoreId: 'sc1', enrollmentId: 'e1', rawScore: 70, notTaking: false }] })
    })
    expect(apiPatch).toHaveBeenCalledTimes(1)
    expect(apiPatch).toHaveBeenCalledWith('/academics/exams/exam 1/scores/sc1?schoolId=school%2F1', { rawScore: 70, notTaking: false })
    expect(out).toEqual({ created: 0, patched: 1, failed: 0, errored: false })
  })
})
