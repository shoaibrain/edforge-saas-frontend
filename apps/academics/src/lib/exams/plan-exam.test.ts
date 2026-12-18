import { describe, expect, it } from 'vitest'
import type { CourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import type { SchoolCalendarDay } from '../../hooks/useDayStatus'
import type { Term } from './dates'
import {
  addDays,
  laySubjects,
  nextExam,
  openDays,
  planCourses,
  planExamName,
  plannedPapers,
  previewGrades,
  skippedDays,
  subjectOrder,
  suggestFirstDay,
  termOfferedCourses,
  yearSequence,
} from './plan-exam'

const terms: Term[] = [
  { id: 't1', name: 'First term', sequence: 1, startDate: '2026-04-14', endDate: '2026-09-15' },
  { id: 't2', name: 'Second term', sequence: 2, startDate: '2026-09-16', endDate: '2027-01-13' },
  { id: 't3', name: 'Third term', sequence: 3, startDate: '2027-01-14', endDate: '2027-04-13' },
]
const PABSON = ['unit_test', 'terminal', 'pre_board', 'final']

function calendar(from: string, to: string, closed: Record<string, string> = {}): Map<string, SchoolCalendarDay> {
  const out = new Map<string, SchoolCalendarDay>()
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const saturday = new Date(`${d}T00:00:00Z`).getUTCDay() === 6
    const name = closed[d]
    out.set(d, { date: d, isInstructionalDay: !name && !saturday, ...(name ? { reason: 'holiday', name } : saturday ? { reason: 'weekend' } : {}) })
  }
  return out
}

const course = (id: string, grades: string[], subject: string, extra: Partial<CourseResponseDto> = {}) =>
  ({ courseId: id, courseName: subject, gradeLevels: grades, academicSubject: subject, isActive: true, ...extra }) as CourseResponseDto

describe('the next exam in the year', () => {
  it('runs each term as tests then a terminal, and ends the year with the pre-board and the final', () => {
    expect(yearSequence(terms, PABSON).map((s) => `${s.termId}:${s.type}`)).toEqual([
      't1:unit_test',
      't1:terminal',
      't2:unit_test',
      't2:terminal',
      't3:unit_test',
      't3:pre_board',
      't3:final',
    ])
  })

  it('suggests the step after the last exam held, counting an exam split by grade once', () => {
    const held = [
      { examName: 'Unit test 1', examType: 'unit_test', startDate: '2026-08-21' },
      { examName: 'First terminal exam', examType: 'terminal', startDate: '2026-10-19' },
      { examName: 'Unit test 2', examType: 'unit_test', startDate: '2026-12-10' },
      { examName: 'Unit test 2', examType: 'unit_test', startDate: '2026-12-10' },
    ] as Pick<ExamResponseDto, 'examName' | 'examType' | 'startDate'>[]
    expect(nextExam(terms, PABSON, held)).toEqual({ termId: 't2', type: 'terminal' })
    expect(nextExam(terms, PABSON, [])).toEqual({ termId: 't1', type: 'unit_test' })
    expect(nextExam(terms, [], held)).toBeNull()
  })

  it("matches each exam on its own term's step, not on the first step of its type", () => {
    const unitTestOfTerm2 = [{ examName: 'Unit test 1', examType: 'unit_test' as const, startDate: '2026-12-10', termId: 't2' as string | undefined }]
    expect(nextExam(terms, PABSON, unitTestOfTerm2)).toEqual({ termId: 't2', type: 'terminal' })
    expect(nextExam(terms, PABSON, [{ ...unitTestOfTerm2[0]!, termId: 't1' }])).toEqual({ termId: 't1', type: 'terminal' })
    expect(nextExam(terms, PABSON, [{ ...unitTestOfTerm2[0]!, termId: undefined }])).toEqual({ termId: 't1', type: 'terminal' })
  })

  it('returns null once the whole sequence has been held', () => {
    const all = yearSequence(terms, PABSON).map((s, i) => ({ examName: `Exam ${i}`, examType: s.type as ExamResponseDto['examType'], startDate: `2026-${String(i + 1).padStart(2, '0')}-10`, termId: s.termId }))
    expect(nextExam(terms, PABSON, all)).toBeNull()
    expect(nextExam(terms, PABSON, all.slice(0, -1))).toEqual({ termId: 't3', type: 'final' })
  })

  it('names a terminal exam by its term place and never repeats a name the year has', () => {
    const base = { type: 'terminal', term: terms[1], typeLabel: 'Terminal exam', ordinals: ['First', 'Second', 'Third'], joined: (a: string, b: string) => `${a}, ${b}` }
    expect(planExamName({ ...base, existing: [] })).toBe('Second terminal exam')
    expect(planExamName({ ...base, existing: ['second terminal exam'] })).toBe('Second terminal exam (2)')
    expect(planExamName({ ...base, type: 'unit_test', typeLabel: 'Unit test', existing: [] })).toBe('Unit test, Second term')
  })
})

describe('the papers', () => {
  it("takes the term's offered courses, and every active course when the term has no offerings", () => {
    const sessions = [
      { academicSessionId: 's1', beginDate: '2026-04-14', endDate: '2026-09-15', gradingPeriodIds: ['t1'] },
      { academicSessionId: 's2', beginDate: '2026-09-16', endDate: '2027-01-13' },
    ]
    const offerings = [
      { courseId: 'a', academicSessionId: 's1' },
      { courseId: 'b', academicSessionId: 's2' },
    ]
    expect([...(termOfferedCourses(terms[1], offerings, sessions) ?? [])]).toEqual(['b'])
    expect(termOfferedCourses(terms[2], offerings, sessions)).toBeNull()
    const courses = [course('a', ['1'], 'english'), course('b', ['1'], 'nepali'), course('c', [], 'art'), course('d', ['2'], 'science', { isActive: false })]
    expect(planCourses(courses, new Set(['b'])).map((c) => c.courseId)).toEqual(['b'])
    expect(planCourses(courses, null).map((c) => c.courseId)).toEqual(['a', 'b'])
  })

  it('gives each subject one day and each chosen grade its own paper', () => {
    const courses = planCourses([course('e1', ['1', '2'], 'english'), course('m1', ['1'], 'mathematics'), course('m2', ['2'], 'mathematics'), course('c2', ['2'], 'computer_science')], null)
    expect(subjectOrder(courses, ['1', '2'])).toEqual(['english', 'mathematics', 'computer_science'])
    const papers = plannedPapers(courses, ['1'], { english: '2026-12-20', mathematics: '2026-12-21' })
    expect(papers.map((p) => [p.courseId, p.grades, p.date])).toEqual([
      ['e1', ['1'], '2026-12-20'],
      ['m1', ['1'], '2026-12-21'],
    ])
  })
})

describe('the days', () => {
  const cal = calendar('2026-12-17', '2027-01-13', { '2026-12-25': 'Christmas Day', '2026-12-30': 'Tamu Lhosar' })

  it('lays one subject per open day, skipping days off and holidays', () => {
    const days = openDays(cal, '2026-12-20')
    expect(laySubjects(['english', 'nepali', 'mathematics', 'science', 'social', 'computer'], days)).toEqual({
      english: '2026-12-20',
      nepali: '2026-12-21',
      mathematics: '2026-12-22',
      science: '2026-12-23',
      social: '2026-12-24',
      computer: '2026-12-27',
    })
    expect(laySubjects(['a', 'b'], ['2026-12-20'])).toEqual({ a: '2026-12-20' })
  })

  it('starts on the first school day after a day off, at least three days ahead', () => {
    expect(suggestFirstDay(terms[1], '2026-12-16', cal)).toBe('2026-12-20')
    expect(suggestFirstDay({ ...terms[1], examStartDate: '2027-01-03' }, '2026-12-16', cal)).toBe('2027-01-03')
    expect(suggestFirstDay(undefined, '2026-12-16', cal)).toBeUndefined()
  })

  it('never suggests a day before today', () => {
    const wide = calendar('2026-04-14', '2027-04-13')
    expect(suggestFirstDay(terms[0], '2026-12-16', wide)).toBeUndefined()
    expect(suggestFirstDay({ ...terms[1], examStartDate: '2026-11-02' }, '2026-12-16', wide)! >= '2026-12-16').toBe(true)
    expect(suggestFirstDay(terms[1], '2026-12-16', wide)! >= '2026-12-16').toBe(true)
    expect(suggestFirstDay(terms[2], '2026-12-16', wide)).toBe('2027-01-17')
  })

  it('starts from today when today is inside the term, and keeps an exam window that has not begun', () => {
    const wide = calendar('2026-04-14', '2027-04-13')
    expect(suggestFirstDay(terms[1], '2026-12-16', wide, 0)).toBe('2026-12-20')
    expect(suggestFirstDay({ ...terms[1], examStartDate: '2026-12-16' }, '2026-12-16', wide)).toBe('2026-12-16')
    expect(suggestFirstDay({ ...terms[1], endDate: '2026-12-16' }, '2026-12-16', wide, 0)).toBe('2026-12-16')
  })

  it('names the closed days inside the exam', () => {
    expect(skippedDays(cal, '2026-12-20', '2026-12-27').map((d) => [d.date, d.name ?? d.reason])).toEqual([
      ['2026-12-25', 'Christmas Day'],
      ['2026-12-26', 'weekend'],
    ])
    expect(skippedDays(cal, undefined, '2026-12-27')).toEqual([])
  })

  it('keeps the grades with the most papers when the routine has room for a few', () => {
    const papers = plannedPapers(planCourses([course('a', ['1', '2', '3'], 'english'), course('b', ['3'], 'nepali'), course('c', ['2'], 'science')], null), ['1', '2', '3'], {})
    expect(previewGrades(papers, ['1', '2', '3'], 2)).toEqual(['2', '3'])
    expect(previewGrades(papers, ['1', '2'], 3)).toEqual(['1', '2'])
  })
})
