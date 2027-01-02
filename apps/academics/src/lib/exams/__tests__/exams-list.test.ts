import { describe, expect, it } from 'vitest'
import type { ExamResponseDto } from '@aibrains/shared-types'
import en from '@edforge/i18n/locales/en/academics.json'
import { examRow, gradesWords, inPreset, nextExam, sortExams, stageIndex, stagePresets, type ExamDates } from '../exams-list'

function t(key: string, o: Record<string, unknown> = {}): string {
  const path = key.split('.')
  let node: unknown = en
  for (const p of path.slice(0, -1)) node = (node as Record<string, unknown>)[p]
  const last = path[path.length - 1]!
  const n = node as Record<string, string>
  const s = typeof o.count === 'number' ? (n[`${last}_${o.count === 1 ? 'one' : 'other'}`] ?? n[last]) : n[last]
  if (typeof s !== 'string') throw new Error(`missing ${key}`)
  return s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(o[k]))
}

const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const dates: ExamDates = {
  day: (iso) => String(Number(iso.slice(8, 10))),
  monthLong: (iso) => M[Number(iso.slice(5, 7)) - 1]!,
  monthDay: (iso) => `${M[Number(iso.slice(5, 7)) - 1]!.slice(0, 3)} ${Number(iso.slice(8, 10))}`,
  sameMonth: (a, b) => a.slice(0, 7) === b.slice(0, 7),
}

const TODAY = '2027-02-10'

function exam(over: Partial<ExamResponseDto>): ExamResponseDto {
  return {
    examId: over.examName ?? 'x',
    schoolId: 's',
    tenantId: 't',
    examName: 'Exam',
    academicYearId: 'y',
    termId: 'term',
    examType: 'term',
    startDate: '2027-02-12',
    endDate: '2027-02-22',
    status: 'scheduled',
    version: 1,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
    ...over,
  } as ExamResponseDto
}

describe('exams list model (design v2 exams/list)', () => {
  it('puts every status on the five stages', () => {
    expect(['draft', 'scheduled', 'in_progress', 'closed', 'published'].map((s) => stageIndex(s as never))).toEqual([0, 1, 2, 3, 4])
  })

  it('says grades as the design does', () => {
    expect(gradesWords(t, ['8', '9', '10'])).toBe('Grades 8 to 10')
    expect(gradesWords(t, ['12', '11'])).toBe('Grades 11 and 12')
    expect(gradesWords(t, ['9'])).toBe('Grade 9')
    expect(gradesWords(t, [])).toBe('')
  })

  it('writes the scheduled row: filled day lead, the date range and papers', () => {
    const r = examRow(exam({ examName: 'Winter term exams', papersTotal: 31 }), t, dates, TODAY)
    expect(r).toMatchObject({ stage: 1, day: '12', month: 'February', filled: true, sub: 'Feb 12 to 22 · 31 papers', note: null })
  })

  it('writes the scoring row with how many papers are scored', () => {
    const r = examRow(exam({ examName: 'Unit test 2', status: 'in_progress', startDate: '2027-01-28', endDate: '2027-02-03', gradeLevels: ['8', '9', '10'], papersTotal: 54, papersMarked: 47 }), t, dates, TODAY)
    expect(r).toMatchObject({ stage: 2, day: '28', month: 'January', filled: true, sub: 'Grades 8 to 10 · 54 papers' })
    expect(r.note).toEqual({ text: '47 of 54 papers scored', tone: null })
  })

  it('writes the results row as ready to publish, outlined', () => {
    const r = examRow(exam({ status: 'closed', resultGenerationStatus: 'generated', gradeLevels: ['3', '4', '5', '6', '7'], papersTotal: 22 }), t, dates, TODAY)
    expect(r).toMatchObject({ stage: 3, filled: false, sub: 'Grades 3 to 7 · 22 papers', note: { text: 'Ready to publish', tone: null } })
  })

  it('never says ready to publish before the results are built', () => {
    expect(examRow(exam({ status: 'closed', resultGenerationStatus: 'failed' }), t, dates, TODAY).note).toEqual({ text: 'Results did not build', tone: 'warn' })
    expect(examRow(exam({ status: 'closed', resultGenerationStatus: 'pending', updatedAt: new Date().toISOString() }), t, dates, TODAY).note).toEqual({ text: 'Results not built yet', tone: null })
  })

  it('tells a scheduled exam whose dates passed what to do', () => {
    const r = examRow(exam({ startDate: '2027-01-12', endDate: '2027-01-22' }), t, dates, TODAY)
    expect(r.note).toEqual({ text: 'Dates passed. Change them or delete the exam', tone: 'warn' })
  })

  it('writes the published row with the day and the students who got results', () => {
    const r = examRow(exam({ status: 'published', startDate: '2026-11-16', endDate: '2026-11-27', publishedAt: '2026-12-04T15:00:00Z', resultCardsPublishedCount: 293 }), t, dates, TODAY)
    expect(r).toMatchObject({ stage: 4, filled: false, sub: 'Published Dec 4 · 293 students', note: null })
    expect(examRow(exam({ status: 'published', publishedAt: '2026-10-09T10:00:00Z' }), t, dates, TODAY).sub).toBe('Published Oct 9')
  })

  it('writes a draft as its planned month only', () => {
    const r = examRow(exam({ examName: 'Finals', status: 'draft', startDate: '2027-06-07', endDate: '2027-06-18' }), t, dates, TODAY)
    expect(r).toMatchObject({ stage: 0, day: null, month: 'June', filled: false, sub: 'Planned for June, not scheduled' })
  })

  it('leads a scheduled, draft or published row with its grades, as drawn', () => {
    const gradeLevels = ['6', '7', '8']
    const dates7 = { startDate: '2027-02-12', endDate: '2027-02-22', gradeLevels }
    expect(examRow(exam({ ...dates7, papersTotal: 31 }), t, dates, TODAY).sub).toBe('Grades 6 to 8 · Feb 12 to 22 · 31 papers')
    expect(examRow(exam({ status: 'draft', startDate: '2027-06-07', gradeLevels }), t, dates, TODAY).sub).toBe('Grades 6 to 8 · planned for June, not scheduled')
    expect(examRow(exam({ status: 'published', publishedAt: '2026-12-04T15:00:00Z', gradeLevels }), t, dates, TODAY).sub).toBe('Grades 6 to 8 · published Dec 4')
  })

  it('counts every stage in the presets, zeros included, and filters by one', () => {
    const rows = [{ stage: 1 }, { stage: 2 }, { stage: 3 }, { stage: 4 }, { stage: 4 }, { stage: 0 }] as const
    expect(stagePresets(rows)).toEqual([
      { key: 'all', count: 6 },
      { key: 'draft', count: 1 },
      { key: 'scheduled', count: 1 },
      { key: 'scoring', count: 1 },
      { key: 'results', count: 1 },
      { key: 'published', count: 2 },
    ])
    expect(stagePresets([{ stage: 4 }]).map((p) => p.count)).toEqual([1, 0, 0, 0, 0, 1])
    expect(inPreset({ stage: 2 }, 'scoring')).toBe(true)
    expect(inPreset({ stage: 2 }, 'results')).toBe(false)
    expect(inPreset({ stage: 2 }, 'all')).toBe(true)
  })

  it('orders newest first with drafts last, and finds the next scheduled exam', () => {
    const list = [
      exam({ examName: 'Fall', status: 'published', startDate: '2026-11-16' }),
      exam({ examName: 'Finals', status: 'draft', startDate: '2027-06-07' }),
      exam({ examName: 'Winter', status: 'scheduled', startDate: '2027-02-12' }),
      exam({ examName: 'UT1', status: 'published', startDate: '2026-10-01' }),
    ]
    expect(sortExams(list).map((e) => e.examName)).toEqual(['Winter', 'Fall', 'UT1', 'Finals'])
    expect(nextExam(list, '2027-02-10')?.examName).toBe('Winter')
    expect(nextExam(list, '2027-02-13')).toBeNull()
  })
})
