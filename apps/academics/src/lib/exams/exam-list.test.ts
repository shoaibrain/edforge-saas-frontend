import { describe, expect, it } from 'vitest'
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'
import { dayParts, daysUntil, gradeSpan, nextExam, orderExams, owesMarks, resultsState, stageCounts, stageIndex } from './exam-list'

const exam = (examName: string, status: ExamStatus, startDate: string, more: Partial<ExamResponseDto> = {}) => ({ examName, status, startDate, ...more }) as ExamResponseDto
const YEAR = [
  exam('Third terminal exam', 'draft', '2027-03-15'),
  exam('Unit test 1', 'published', '2026-08-21'),
  exam('Unit test 2 (1 to 5)', 'in_progress', '2026-12-10', { marksLeft: 3 }),
  exam('First terminal exam', 'published', '2026-10-19'),
  exam('Unit test 2 (6 to 8)', 'closed', '2026-12-10', { resultGenerationStatus: 'generated' }),
  exam('Second terminal exam', 'scheduled', '2026-12-20'),
]

describe('the exam lifecycle', () => {
  it('orders the five stages as the API names them', () => {
    expect((['draft', 'scheduled', 'in_progress', 'closed', 'published'] as const).map(stageIndex)).toEqual([0, 1, 2, 3, 4])
  })

  it('counts each stage and All, adding up', () => {
    expect(stageCounts(YEAR)).toEqual({ '': 6, draft: 1, scheduled: 1, in_progress: 1, closed: 1, published: 2 })
  })

  it('reads the year: next up, results before marking, published latest first, then drafts', () => {
    expect(orderExams(YEAR).map((e) => e.examName)).toEqual([
      'Second terminal exam',
      'Unit test 2 (6 to 8)',
      'Unit test 2 (1 to 5)',
      'First terminal exam',
      'Unit test 1',
      'Third terminal exam',
    ])
  })

  it('finds the next exam to start, and none once all have started', () => {
    expect(nextExam(YEAR, '2026-12-16')?.examName).toBe('Second terminal exam')
    expect(nextExam(YEAR, '2027-03-16')).toBeUndefined()
    expect(daysUntil('2026-12-20', '2026-12-16')).toBe(4)
    expect(daysUntil('2026-12-16', '2026-12-16')).toBe(0)
  })

  it('says where the results are', () => {
    expect(resultsState(exam('a', 'closed', '', { resultGenerationStatus: 'generated' }))).toBe('ready')
    expect(resultsState(exam('a', 'closed', '', { resultGenerationStatus: 'failed' }))).toBe('failed')
    expect(resultsState(exam('a', 'closed', '', { resultGenerationStatus: 'pending' }))).toBe('building')
    expect(resultsState(exam('a', 'published', ''))).toBe('published')
    expect(resultsState(exam('a', 'in_progress', ''))).toBeNull()
  })

  it('owes marks only in marking with marks left', () => {
    expect(owesMarks(exam('a', 'in_progress', '', { marksLeft: 3 }))).toBe(true)
    expect(owesMarks(exam('a', 'in_progress', '', { marksLeft: 0 }))).toBe(false)
    expect(owesMarks(exam('a', 'in_progress', ''))).toBe(false)
    expect(owesMarks(exam('a', 'closed', '', { marksLeft: 3 }))).toBe(false)
  })
})

describe('gradeSpan', () => {
  const order = ['PG', 'NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
  const label = (c: string) => ({ NUR: 'Nursery', LKG: 'Lower KG', UKG: 'Upper KG' })[c] ?? c

  it('names one grade, a pair, a run and a list', () => {
    expect(gradeSpan([], order, label)).toEqual({ kind: 'none' })
    expect(gradeSpan(['9'], order, label)).toEqual({ kind: 'one', grade: '9' })
    expect(gradeSpan(['10', '9'], order, label)).toEqual({ kind: 'pair', a: '9', b: '10' })
    expect(gradeSpan(['3', '1', '2', '5', '4'], order, label)).toEqual({ kind: 'range', from: '1', to: '5' })
    expect(gradeSpan(['1', '3', '5'], order, label)).toEqual({ kind: 'list', grades: ['1', '3', '5'] })
  })

  it('keeps the school order and its own labels for named grades', () => {
    expect(gradeSpan(['UKG', 'NUR', 'LKG'], order, label)).toEqual({ kind: 'list', grades: ['Nursery', 'Lower KG', 'Upper KG'] })
  })
})

describe('dayParts', () => {
  it('reads a day in Bikram Sambat, in English and Nepali digits', () => {
    expect(dayParts('2026-12-20', 'bikram_sambat', 'en')).toEqual({ day: '5', month: 'Poush' })
    expect(dayParts('2026-12-20', 'bikram_sambat', 'ne').day).toBe('५')
  })

  it('reads a day in the Gregorian calendar', () => {
    expect(dayParts('2026-12-20', 'gregorian', 'en')).toEqual({ day: '20', month: 'Dec' })
  })
})
