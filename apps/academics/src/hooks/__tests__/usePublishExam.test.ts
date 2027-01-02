import { describe, expect, it, vi } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { createElement, type ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { publishRefusal, runPublish, usePublishExam, type PublishDeps } from '../usePublishExam'

const exam = { examId: 'e', schoolId: 's', status: 'closed', resultGenerationStatus: 'generated', examType: 'terminal' } as ExamResponseDto
const card = (id: string, status = 'draft', o: Partial<ResultCardResponseDto> = {}) => ({ cardId: id, enrollmentId: `en-${id}`, status, classTeacherRemark: 'Works steadily.', conduct: 'Good', ...o }) as ResultCardResponseDto
const conflict = () => new AxiosError('x', 'ERR', undefined, undefined, { status: 409, data: {} } as AxiosResponse)

function deps(cards: ResultCardResponseDto[], fail?: string): PublishDeps & { order: string[] } {
  const order: string[] = []
  return {
    order,
    readCards: vi.fn(async () => cards),
    readCard: vi.fn(async (c) => { order.push(`read:${c.cardId}`); return c }),
    publishCard: vi.fn(async (c) => { if (c.cardId === fail) throw new Error('boom'); order.push(`pub:${c.cardId}`) }),
    publishExam: vi.fn(async () => { order.push('exam') }),
  }
}

vi.mock('@edforge/abac', () => ({ useAcadFlag: () => false }))
vi.mock('../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

describe('usePublishExam', () => {
  it('stays busy until the page has read the new state, so Publish cannot be pressed twice', async () => {
    const client = new QueryClient()
    let release = () => {}
    vi.spyOn(client, 'invalidateQueries').mockImplementationOnce(() => new Promise<void>((done) => { release = done }))
    const d = deps([card('a')])
    const { result } = renderHook(() => usePublishExam(exam, d), { wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children) })
    let run: Promise<unknown> = Promise.resolve()
    act(() => { run = result.current.run() })
    await waitFor(() => expect(d.publishExam).toHaveBeenCalled())
    expect(result.current.running).toBe(true)
    await act(async () => { release(); await run })
    expect(result.current.running).toBe(false)
    expect(result.current.finished).toBe(true)
  })
})

describe('runPublish with the bulk read (edforge#1770)', () => {
  it('publishes in one call, never card by card, then the exam', async () => {
    const d = deps([card('a'), card('b')])
    d.bulkPublish = vi.fn(async () => ({ examId: 'e', published: 2, alreadyPublished: 0, failed: [] }))
    expect(await runPublish(exam, d, () => {})).toEqual({ ok: true, done: 2, total: 2 })
    expect(d.publishCard).not.toHaveBeenCalled()
    expect(d.publishExam).toHaveBeenCalledTimes(1)
  })

  it('a card the server could not publish stops the run before the exam', async () => {
    const d = deps([card('a'), card('b')])
    d.bulkPublish = vi.fn(async () => ({ examId: 'e', published: 1, alreadyPublished: 0, failed: [{ cardId: 'b', studentId: 'sb', errorCode: 'X' }] }))
    expect(await runPublish(exam, d, () => {})).toEqual({ ok: false, done: 1, total: 2 })
    expect(d.publishExam).not.toHaveBeenCalled()
  })
})

describe('runPublish: the server holds the publish', () => {
  it('counts nothing as published and leaves the exam closed', async () => {
    const d = deps([card('a'), card('b')])
    d.bulkPublish = vi.fn(async () => ({ examId: 'e', published: 0, alreadyPublished: 0, held: true, leftOut: 0, failed: [{ cardId: 'b', studentId: 'sb', errorCode: 'RESULT_CHANGED' }] }))
    const progress = vi.fn()
    await expect(runPublish(exam, d, progress)).resolves.toMatchObject({ ok: false, done: 0, total: 2 })
    expect(progress).toHaveBeenLastCalledWith(0, 2)
    expect(d.publishExam).not.toHaveBeenCalled()
  })
})

describe('runPublish: students left out', () => {
  const answer = (published: number, leftOut: number) => ({ examId: 'e', published, alreadyPublished: 0, held: false, leftOut, failed: [] })

  it('sends them to publish-all and publishes the exam for the rest', async () => {
    const d = deps([card('a', 'draft', { studentId: 'sa' }), card('b', 'draft', { studentId: 'sb', classTeacherRemark: '' })])
    d.bulkPublish = vi.fn(async () => answer(1, 1))
    await expect(runPublish(exam, d, () => {}, { excludeStudentIds: ['sb'] })).resolves.toEqual({ ok: true, done: 1, total: 1 })
    expect(d.bulkPublish).toHaveBeenCalledWith('e', 's', ['sb'])
    expect(d.publishExam).toHaveBeenCalledTimes(1)
  })

  it('never publishes them card by card', async () => {
    const d = deps([card('a', 'draft', { studentId: 'sa' }), card('b', 'draft', { studentId: 'sb' })])
    await expect(runPublish(exam, d, () => {}, { excludeStudentIds: ['sb'] })).resolves.toMatchObject({ ok: true, done: 1 })
    expect(d.order).toEqual(['read:a', 'pub:a', 'exam'])
  })

  it('publishes the rest of a published exam without publishing the exam again', async () => {
    const d = deps([card('a', 'published'), card('b')])
    d.bulkPublish = vi.fn(async () => ({ ...answer(1, 0), alreadyPublished: 1 }))
    await expect(runPublish({ ...exam, status: 'published' }, d, () => {})).resolves.toEqual({ ok: true, done: 2, total: 2 })
    expect(d.publishExam).not.toHaveBeenCalled()
  })

  it('does not go card by card while another publish of the exam is running', async () => {
    const d = deps([card('a')])
    d.bulkPublish = vi.fn(async () => { throw new AxiosError('x', 'ERR', undefined, undefined, { status: 409, data: { code: 'RESULT_RUN_OPEN' } } as AxiosResponse) })
    await expect(runPublish(exam, d, () => {})).resolves.toEqual({ ok: false, done: 0, total: 1 })
    expect(d.publishCard).not.toHaveBeenCalled()
    expect(d.publishExam).not.toHaveBeenCalled()
  })
})

describe('runPublish', () => {
  it('publishes every draft (re-read first), then the exam last', async () => {
    const d = deps([card('a'), card('b', 'published'), card('c')])
    const r = await runPublish(exam, d, () => {})
    expect(r).toEqual({ ok: true, done: 3, total: 3 })
    expect(d.order.indexOf('read:a')).toBeLessThan(d.order.indexOf('pub:a'))
    expect(d.order[d.order.length - 1]).toBe('exam')
    expect(d.publishCard).toHaveBeenCalledTimes(2)
  })

  it('stops on a failure and never publishes the exam; a 409 on a published card counts as done', async () => {
    const d = deps([card('a'), card('b')], 'b')
    const r = await runPublish(exam, d, () => {})
    expect(r.ok).toBe(false)
    expect(d.publishExam).not.toHaveBeenCalled()
    const c = deps([card('a')])
    c.publishCard = vi.fn(async () => { throw conflict() })
    c.readCard = vi.fn<PublishDeps['readCard']>().mockResolvedValueOnce(card('a')).mockResolvedValueOnce(card('a', 'published'))
    expect((await runPublish(exam, c, () => {})).ok).toBe(true)
  })

  it('a 409 that leaves the card a draft stops the run before the exam', async () => {
    const d = deps([card('a')])
    d.publishCard = vi.fn(async () => { throw conflict() })
    expect(await runPublish(exam, d, () => {})).toEqual({ ok: false, done: 0, total: 1 })
    expect(d.publishExam).not.toHaveBeenCalled()
  })

  it('refuses a Final and an exam whose cards are not ready', async () => {
    expect(publishRefusal({ ...exam, examType: 'final' })).toBe('final')
    expect(publishRefusal({ ...exam, resultGenerationStatus: 'pending' })).toBe('notReady')
    const d = deps([card('a')])
    expect((await runPublish({ ...exam, examType: 'final' }, d, () => {})).ok).toBe(false)
    expect(d.readCards).not.toHaveBeenCalled()
  })
})

describe('runPublish: cards missing a remark or conduct (EXM-2)', () => {
  const incomplete = (n: number) =>
    new AxiosError('x', 'ERR', undefined, undefined, { status: 409, data: { statusCode: 409, code: 'EXAM_PUBLISH_INCOMPLETE_REMARKS', message: 'x', missingRemarksCount: n } } as AxiosResponse)

  it('stops before publishing any card and returns how many cards lack a remark or conduct', async () => {
    const d = deps([card('a', 'draft', { classTeacherRemark: '' }), card('b', 'draft', { conduct: null }), card('c')])
    const r = await runPublish(exam, d, () => {})
    expect(r).toEqual({ ok: false, done: 0, total: 3, missingRemarks: 2 })
    expect(d.publishCard).not.toHaveBeenCalled()
    expect(d.publishExam).not.toHaveBeenCalled()
  })

  it('publishes with acknowledgeIncompleteRemarks once acknowledged', async () => {
    const d = deps([card('a', 'draft', { classTeacherRemark: '  ' }), card('b')])
    const r = await runPublish(exam, d, () => {}, { acknowledgeIncompleteRemarks: true })
    expect(r).toEqual({ ok: true, done: 2, total: 2 })
    expect(d.publishExam).toHaveBeenCalledWith('e', 's', { acknowledgeIncompleteRemarks: true })
  })

  it("reads the server's 409 count on the exam step and asks instead of failing", async () => {
    const d = deps([card('a')])
    d.publishExam = vi.fn(async () => { throw incomplete(12) })
    expect(await runPublish(exam, d, () => {})).toEqual({ ok: false, done: 1, total: 1, missingRemarks: 12 })
    const again = deps([card('a', 'published')])
    again.publishExam = vi.fn(async () => { throw incomplete(12) })
    await expect(runPublish(exam, again, () => {}, { acknowledgeIncompleteRemarks: true })).rejects.toBeInstanceOf(AxiosError)
  })

  it('asks on 409 EXAM_MARKS_MISSING and only sends acknowledgeMissingMarks when confirmed (#1870)', async () => {
    const missingErr = new AxiosError('x', 'ERR', undefined, undefined, {
      status: 409,
      data: { statusCode: 409, code: 'EXAM_MARKS_MISSING', message: 'missing', marksLeft: 7 },
    } as AxiosResponse)
    const d = deps([card('a')])
    d.publishExam = vi.fn(async () => { throw missingErr })
    expect(await runPublish(exam, d, () => {})).toEqual({ ok: false, done: 1, total: 1, missingMarks: 7 })
    expect(d.publishExam).toHaveBeenCalledWith('e', 's', {})

    const okDeps = deps([card('a', 'published')])
    expect(await runPublish(exam, okDeps, () => {}, { acknowledgeMissingMarks: true })).toEqual({ ok: true, done: 1, total: 1 })
    expect(okDeps.publishExam).toHaveBeenCalledWith('e', 's', { acknowledgeMissingMarks: true })
  })
})

describe('runPublish when publish-all gets no answer', () => {
  it('goes card by card, skipping what already went out, and publishes the exam', async () => {
    const d = deps([card('a'), card('b')])
    d.bulkPublish = vi.fn(async () => { throw new Error('timeout') })
    d.readCard = vi.fn(async (c) => (c.cardId === 'a' ? { ...c, status: 'published' } as ResultCardResponseDto : c))
    await expect(runPublish(exam, d, () => {})).resolves.toMatchObject({ ok: true, done: 2, total: 2 })
    expect(d.order).toEqual(['pub:b', 'exam'])
  })
})
