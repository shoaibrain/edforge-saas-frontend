/** R3 (#779 re-test): changing a saved mark names the school, as the score API requires. */
import { describe, expect, it, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const { apiPatch, apiDelete } = vi.hoisted(() => ({ apiPatch: vi.fn(async () => ({})), apiDelete: vi.fn(async (): Promise<unknown> => undefined) }))
vi.mock('../../lib/api', async () => ({ ...(await vi.importActual<object>('../../lib/api')), apiPatch, apiDelete }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))

import { AxiosError, type AxiosResponse } from 'axios'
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
    expect(out).toEqual({ created: 0, patched: 1, cleared: 0, failed: 0, errored: false, refusal: null })
  })
})

describe('useSaveMarks: a cleared mark (A2)', () => {
  it('deletes each emptied saved score with the school named, and counts it saved', async () => {
    apiDelete.mockClear()
    const { result } = renderHook(() => useSaveMarks('exam 1', 'school/1'), { wrapper })
    let out: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      out = await result.current.save({ examCourseId: 'p1', creates: [], patches: [], deletes: [{ scoreId: 'sc2', enrollmentId: 'e2' }] })
    })
    expect(apiDelete).toHaveBeenCalledWith('/academics/exams/exam 1/scores/sc2?schoolId=school%2F1')
    expect(out).toEqual({ created: 0, patched: 0, cleared: 1, failed: 0, errored: false, refusal: null })
  })

  it('reports a refused delete as failed, with the refusal named', async () => {
    apiDelete.mockRejectedValueOnce(new AxiosError('Conflict', '409', undefined, undefined, { status: 409, data: { code: 'EXAM_LOCKED', message: 'locked' } } as AxiosResponse))
    const { result } = renderHook(() => useSaveMarks('exam 1', 'school/1'), { wrapper })
    let out: Awaited<ReturnType<typeof result.current.save>> | undefined
    await act(async () => {
      out = await result.current.save({ examCourseId: 'p1', creates: [], patches: [], deletes: [{ scoreId: 'sc2', enrollmentId: 'e2' }] })
    })
    expect(out).toEqual({ created: 0, patched: 0, cleared: 0, failed: 1, errored: true, refusal: 'EXAM_LOCKED' })
  })
})

describe('useSaveMarks: the version of the mark as read', () => {
  it('goes with a correction and with a clear, so a newer mark is refused and not overwritten', async () => {
    apiPatch.mockClear()
    apiDelete.mockClear()
    const client = new QueryClient()
    client.setQueryData(['exam-scores', 'exam 1', 'all', 'school/1'], {
      items: [{ examScoreId: 'sc1', version: 3 }, { examScoreId: 'sc2', version: 5 }],
    })
    const { result } = renderHook(() => useSaveMarks('exam 1', 'school/1'), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
    await act(async () => {
      await result.current.save({ examCourseId: 'p1', creates: [], patches: [{ scoreId: 'sc1', enrollmentId: 'e1', rawScore: 70 }], deletes: [{ scoreId: 'sc2', enrollmentId: 'e2' }] })
    })
    expect(apiPatch).toHaveBeenCalledWith('/academics/exams/exam 1/scores/sc1?schoolId=school%2F1', { rawScore: 70, expectedVersion: 3 })
    expect(apiDelete).toHaveBeenCalledWith('/academics/exams/exam 1/scores/sc2?schoolId=school%2F1&expectedVersion=5')
  })
})
