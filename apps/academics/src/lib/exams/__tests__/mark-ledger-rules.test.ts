/**
 * The mark ledger's rules (AC-10): 2078 letter grades, NG for a part under its
 * own pass mark with the part named, last term's exam and mark, the "7 or 70?"
 * catch, and the middle mark.
 */
import { describe, expect, it } from 'vitest'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { letterFor, paperGrade } from '../letter-grade'
import { lastTermOnPart, leadPart, middleMark, previousExam, shapeBin, SHAPE_BINS, typoCatch } from '../mark-look'

const theory = (value: number) => ({ code: 'theory', label: 'Theory', value, full: 75, pass: 26.25 })
const practical = (value: number) => ({ code: 'practical', label: 'Practical', value, full: 25, pass: 10 })

describe('letter grades (2078)', () => {
  it('bands A+ 90, A 80, B+ 70, B 60, C+ 50, C 40, D 35, NG below', () => {
    expect([95, 90, 85, 72, 60, 55, 40, 35, 34.9].map((p) => letterFor(p).letter)).toEqual(['A+', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'NG'])
    expect(letterFor(90).gp).toBe(4)
    expect(letterFor(10).gp).toBe(0)
  })

  it('grades theory and practical separately: a part under its pass mark is NG and is named', () => {
    expect(paperGrade([theory(60), practical(20)], 100)).toEqual({ total: 80, letter: 'A', gp: 3.6, failed: null })
    expect(paperGrade([theory(20), practical(25)], 100).failed).toEqual({ code: 'theory', label: 'Theory', passPercent: 35 })
    expect(paperGrade([theory(70), practical(9)], 100)).toMatchObject({ letter: 'NG', failed: { label: 'Practical', passPercent: 40 } })
  })

  it('a unit test is one part at 35%, with no grace marks', () => {
    expect(paperGrade([{ code: '', label: 'Marks', value: 3.5, full: 10, pass: 3.5 }], 10).letter).toBe('D')
    expect(paperGrade([{ code: '', label: 'Marks', value: 3, full: 10, pass: 3.5 }], 10).letter).toBe('NG')
  })
})

const exam = (o: Partial<ExamResponseDto>) => ({ examId: 'x', examType: 'terminal', status: 'published', startDate: '2026-01-01', endDate: '2026-01-02', gradeLevels: ['8'], ...o }) as ExamResponseDto

describe('last term', () => {
  it('is the latest closed or published exam before this one covering the grade, the same kind first', () => {
    const now = exam({ examId: 'now', status: 'in_progress', startDate: '2026-12-20', endDate: '2026-12-27' })
    const list = [
      now,
      exam({ examId: 'first', endDate: '2026-10-26' }),
      exam({ examId: 'unit', examType: 'unit_test', status: 'closed', endDate: '2026-12-10' }),
      exam({ examId: 'other-grade', endDate: '2026-11-30', gradeLevels: ['9'] }),
      exam({ examId: 'draft', status: 'draft', endDate: '2026-11-30' }),
    ]
    expect(previousExam(list, now, '8')?.examId).toBe('first')
    expect(previousExam(list.filter((e) => e.examId !== 'first'), now, '8')?.examId).toBe('unit')
  })

  it('reads last term on the same part, scaled to this part', () => {
    const part = leadPart({ maxMarks: 100, passingMarks: 40, components: [{ code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 26.25 }] })
    expect(part).toMatchObject({ code: 'theory', whole: false })
    expect(lastTermOnPart({ rawScore: 64 } as never, { maxMarks: 100 }, part)).toBe(48)
    expect(lastTermOnPart({ rawScore: 80, componentScores: { theory: 60 } } as never, { maxMarks: 100, components: [{ code: 'theory', fullMarks: 75, passMarks: 26.25 }] }, part)).toBe(60)
    expect(lastTermOnPart({ rawScore: 0, notTaking: true } as never, { maxMarks: 100 }, part)).toBeNull()
  })
})

describe('the 7 or 70? catch', () => {
  it('asks when a mark is a third of last term or less, offering the tenfold mark when it fits', () => {
    expect(typoCatch(7, 48, 75)).toEqual({ last: 48, tenfold: 70 })
    expect(typoCatch(9, 60, 75)).toEqual({ last: 60, tenfold: null })
    expect(typoCatch(20, 48, 75)).toBeNull()
    expect(typoCatch(5, 20, 75)).toBeNull()
    expect(typoCatch(null, 48, 75)).toBeNull()
  })

  it('reads the middle mark and drops each mark into a fifteenth of the range', () => {
    expect(middleMark([])).toBeNull()
    expect(middleMark([40, 10, 30, 20])).toBe(30)
    expect(shapeBin(0, 75)).toBe(0)
    expect(shapeBin(75, 75)).toBe(SHAPE_BINS - 1)
  })
})
