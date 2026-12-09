import { describe, expect, it } from 'vitest'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { buildExamsView, examFlags, groupByGrade, mayHaveStopped, sortExams } from './list-view'
import type { Term } from './dates'

const terms: Term[] = [
  { id: 't1', name: 'Term 1', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-15' },
  { id: 't3', name: 'Term 3', sequence: 3, startDate: '2026-10-17', endDate: '2027-01-14' },
]
const today = '2026-11-28'
const ex = (o: Partial<ExamResponseDto> & { examId: string }): ExamResponseDto =>
  ({ examName: o.examId, examType: 'terminal', status: 'draft', termId: 't3', startDate: '2026-12-01', endDate: '2026-12-05', gradeLevels: ['9'], version: 1, updatedAt: '2026-11-01T00:00:00Z', ...o }) as ExamResponseDto

const exams = [
  ex({ examId: 'live', status: 'in_progress', startDate: '2026-11-20', endDate: today, gradeLevels: ['9', '10'] }),
  ex({ examId: 'failed', status: 'closed', resultGenerationStatus: 'failed', startDate: '2026-11-01', endDate: '2026-11-05' }),
  ex({ examId: 'ready', status: 'closed', resultGenerationStatus: 'generated', termId: 't1', startDate: '2026-07-01', endDate: '2026-07-05' }),
  ex({ examId: 'empty', status: 'draft', examType: 'final', gradeLevels: ['5'] }),
  ex({ examId: 'sched', status: 'scheduled', startDate: '2026-12-10', endDate: '2026-12-12' }),
  ex({ examId: 'pub', status: 'published', termId: 't1', startDate: '2026-06-01', endDate: '2026-06-03' }),
]
const base = { exams, terms, draftsWithoutPapers: new Set(['empty']), draftCards: new Map([['ready', { drafts: 32, capped: false }]]), today }

describe('buildExamsView', () => {
  it('defaults to the current term; chips add up to All', () => {
    const v = buildExamsView({ ...base, search: {} })
    expect(v.term?.id).toBe('t3')
    expect(v.rows.map((r) => r.examId)).toEqual(['live', 'empty', 'sched', 'failed'])
    expect(v.chips.all).toBe(v.chips.draft + v.chips.scheduled + v.chips.in_progress + v.chips.closed + v.chips.published)
    expect(v.termSection).toMatchObject({ count: 4, byStatus: { scheduled: 1, in_progress: 1, closed: 1 } })
  })

  it('counts flags across the year and filters by a flag or Needs action', () => {
    const v = buildExamsView({ ...base, search: { flag: 'ready' } })
    expect(v.flags.live).toEqual(['live'])
    expect(v.flags.failed).toEqual(['failed'])
    expect(v.flags.ready).toEqual(['ready'])
    expect(v.flags.readyCards).toEqual({ count: 32, capped: false })
    expect(v.flags.empty).toEqual(['empty'])
    expect(v.rows.map((r) => r.examId)).toEqual(['ready'])
    expect(buildExamsView({ ...base, search: { flag: 'action' } }).rows).toHaveLength(4)
  })

  it('filters the whole year by chip, grade, type and name', () => {
    const v = buildExamsView({ ...base, search: { term: 'all', chip: 'closed' } })
    expect(v.rows.map((r) => r.examId).sort()).toEqual(['failed', 'ready'])
    expect(buildExamsView({ ...base, search: { term: 'all', grade: '10' } }).rows.map((r) => r.examId)).toEqual(['live'])
    expect(buildExamsView({ ...base, search: { term: 'all', type: 'final' } }).rows.map((r) => r.examId)).toEqual(['empty'])
    expect(buildExamsView({ ...base, search: { term: 'all', q: 'SCH' } }).rows.map((r) => r.examId)).toEqual(['sched'])
    expect(buildExamsView({ ...base, search: { term: 'all' } }).strip.map((s) => s.exams.length)).toEqual([2, 4])
  })

  it('flags generated exams as ready until their cards are counted, and stale pending as stopped', () => {
    const generated = ex({ examId: 'g', status: 'closed', resultGenerationStatus: 'generated' })
    expect(examFlags(generated, { today, draftsWithoutPapers: new Set(), draftCards: new Map() })).toEqual(['ready'])
    expect(examFlags(generated, { today, draftsWithoutPapers: new Set(), draftCards: new Map([['g', { drafts: 0, capped: false }]]) })).toEqual([])
    expect(mayHaveStopped(ex({ examId: 'p', status: 'closed', resultGenerationStatus: 'pending', updatedAt: '2026-11-28T00:00:00Z' }), Date.parse('2026-11-28T00:20:00Z'))).toBe(true)
  })

  it('sorts soonest first (ongoing and upcoming, then the past) and groups by grade', () => {
    expect(sortExams(exams, undefined, today).map((e) => e.examId).slice(0, 2)).toEqual(['live', 'empty'])
    expect(sortExams(exams, 'name', today)[0]?.examId).toBe('empty')
    const groups = groupByGrade(exams.slice(0, 1), ['9', '10'])
    expect(groups.map((g) => g.grade)).toEqual(['9', '10'])
  })
})
