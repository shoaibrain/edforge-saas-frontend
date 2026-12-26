/**
 * Result card and exam paper requests against the server's own rule: its permission guard
 * answers 400 to anyone but a tenant admin who names no `schoolId` (params,
 * query or body), on each of these routes. A mock that answers without it
 * hides a page that fails for principals and vice principals.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { SetupServerApi } from 'msw/node'
import type { ExamResponseDto } from '@aibrains/shared-types'

// The workspace MSW server (started by the root vitest setup), loaded by a
// non-literal path so the academics typecheck does not pull in test-utils.
const SERVER_MODULE = '../../../../../test-utils/mocks/server'
const { server } = (await import(/* @vite-ignore */ SERVER_MODULE)) as { server: SetupServerApi }

const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'ten-1' }))}.sig`
vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))

import { deleteExamCourse, updateExamCourse, updateResultCardConduct, updateResultCardRemark } from '../../services/academics.service'
import { usePublishExam } from '../usePublishExam'
import { usePublishedCards } from '../../components/students/profile/phone/results'

const SCHOOL = 'sch-1'
const card = { cardId: 'c1', enrollmentId: 'e1', schoolId: SCHOOL, examId: 'x1', status: 'draft', conduct: 'Good', classTeacherRemark: 'Steady', courseScores: [] }

/** The guard: no `schoolId` anywhere is a 400; another school's is a 403. */
async function guarded(request: Request, answer: () => Response) {
  const body = request.method === 'GET' || request.method === 'DELETE' ? {} : ((await request.clone().json().catch(() => ({}))) as { schoolId?: string })
  const schoolId = new URL(request.url).searchParams.get('schoolId') ?? body.schoolId
  if (!schoolId) return HttpResponse.json({ message: 'Missing required parameter: schoolId' }, { status: 400 })
  if (schoolId !== SCHOOL) return HttpResponse.json({ message: 'Permission denied' }, { status: 403 })
  return answer()
}

let published: boolean
beforeEach(() => {
  published = false
  server.use(
    http.get('*/academics/result-cards', ({ request }) => guarded(request, () => HttpResponse.json({ items: [{ ...card, status: published ? 'published' : 'draft' }], hasMore: false }))),
    http.get('*/academics/result-cards/:cardId', ({ request }) => guarded(request, () => HttpResponse.json(card))),
    http.patch('*/academics/result-cards/:cardId/conduct', ({ request }) => guarded(request, () => HttpResponse.json(card))),
    http.patch('*/academics/result-cards/:cardId/remark', ({ request }) => guarded(request, () => HttpResponse.json(card))),
    http.patch('*/academics/result-cards/:cardId/publish', ({ request }) =>
      guarded(request, () => {
        published = true
        return HttpResponse.json({ ...card, status: 'published' })
      }),
    ),
    http.patch('*/academics/exams/:examId/courses/:paperId', ({ request }) => guarded(request, () => HttpResponse.json({ examCourseId: 'p1' }))),
    http.delete('*/academics/exams/:examId/courses/:paperId', ({ request }) => guarded(request, () => new HttpResponse(null, { status: 204 }))),
    http.patch('*/academics/exams/:examId/status', () => HttpResponse.json({ examId: 'x1', status: 'published' })),
  )
})
afterEach(cleanup)

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('result card and exam paper requests name the school', () => {
  it('edits and removes an exam paper', async () => {
    await expect(updateExamCourse('x1', 'p1', SCHOOL, {})).resolves.toMatchObject({ examCourseId: 'p1' })
    await expect(deleteExamCourse('x1', 'p1', SCHOOL)).resolves.not.toThrow()
  })

  it('saves the conduct and the remark', async () => {
    await expect(updateResultCardConduct('c1', 'e1', SCHOOL, 'Good')).resolves.toMatchObject({ cardId: 'c1' })
    await expect(updateResultCardRemark('c1', 'e1', SCHOOL, 'Steady')).resolves.toMatchObject({ cardId: 'c1' })
  })

  it("publishes an exam's cards one by one", async () => {
    const exam = { examId: 'x1', schoolId: SCHOOL, status: 'closed', resultGenerationStatus: 'generated', examType: 'unit' } as unknown as ExamResponseDto
    const { result } = renderHook(() => usePublishExam(exam), { wrapper })
    let outcome: Awaited<ReturnType<typeof result.current.run>> | undefined
    await act(async () => {
      outcome = await result.current.run()
    })
    expect(outcome).toEqual({ ok: true, done: 1, total: 1 })
    expect(published).toBe(true)
  })

  it("reads a student's published results", async () => {
    published = true
    const { result } = renderHook(() => usePublishedCards(SCHOOL, 'e1'), { wrapper })
    await waitFor(() => expect(result.current.cards).toHaveLength(1))
    expect(result.current.isError).toBe(false)
  })
})
