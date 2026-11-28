import { describe, expect, it, vi } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { publishRefusal, runPublish, type PublishDeps } from '../usePublishExam'

const exam = { examId: 'e', schoolId: 's', status: 'closed', resultGenerationStatus: 'generated', examType: 'terminal' } as ExamResponseDto
const card = (id: string, status = 'draft') => ({ cardId: id, enrollmentId: `en-${id}`, status }) as ResultCardResponseDto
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

describe('runPublish', () => {
  it('publishes every draft (re-read first), then the exam last', async () => {
    const d = deps([card('a'), card('b', 'published'), card('c')])
    const r = await runPublish(exam, d, () => {})
    expect(r).toEqual({ ok: true, done: 3, total: 3 })
    expect(d.order.indexOf('read:a')).toBeLessThan(d.order.indexOf('pub:a'))
    expect(d.order[d.order.length - 1]).toBe('exam')
    expect(d.publishCard).toHaveBeenCalledTimes(2)
  })

  it('stops on a failure and never publishes the exam; 409 counts as done', async () => {
    const d = deps([card('a'), card('b')], 'b')
    const r = await runPublish(exam, d, () => {})
    expect(r.ok).toBe(false)
    expect(d.publishExam).not.toHaveBeenCalled()
    const c = deps([card('a')])
    c.publishCard = vi.fn(async () => { throw conflict() })
    expect((await runPublish(exam, c, () => {})).ok).toBe(true)
  })

  it('refuses a Final and an exam whose cards are not ready', async () => {
    expect(publishRefusal({ ...exam, examType: 'final' })).toBe('final')
    expect(publishRefusal({ ...exam, resultGenerationStatus: 'pending' })).toBe('notReady')
    const d = deps([card('a')])
    expect((await runPublish({ ...exam, examType: 'final' }, d, () => {})).ok).toBe(false)
    expect(d.readCards).not.toHaveBeenCalled()
  })
})
