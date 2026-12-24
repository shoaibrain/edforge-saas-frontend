import { describe, expect, it } from 'vitest'
import type { ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { badParts, isIn, middleScore, nextBook, partFilled, partsOf, pickPaper, rowResult, scoreProblem, sheetCounts, typedOf, withTyped, WHOLE } from '../enter-scores'

const split = { examCourseId: 'p1', maxMarks: 100, passingMarks: 60, components: [{ code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 45 }, { code: 'practical', fullMarks: 25, passMarks: 15 }] }
const parts = partsOf(split, 'Score')
const policy = {
  minimumPassingGrade: 60,
  letterGrades: [
    { letter: 'A', minPercentage: 90, maxPercentage: 100, gpaPoints: 4 },
    { letter: 'B', minPercentage: 80, maxPercentage: 89.99, gpaPoints: 3 },
    { letter: 'C', minPercentage: 70, maxPercentage: 79.99, gpaPoints: 2 },
    { letter: 'D', minPercentage: 60, maxPercentage: 69.99, gpaPoints: 1 },
    { letter: 'F', minPercentage: 0, maxPercentage: 59.99, gpaPoints: 0, isPassing: false },
  ],
}

describe('enter scores', () => {
  it('reads parts from the paper, or one part named by the caller', () => {
    expect(parts.map((p) => [p.code, p.label, p.full, p.pass])).toEqual([['theory', 'Theory', 75, 45], ['practical', 'Practical', 25, 15]])
    expect(partsOf({ examCourseId: 'u', maxMarks: 20, passingMarks: 12 }, 'Score')).toEqual([{ code: WHOLE, label: 'Score', full: 20, pass: 12 }])
  })

  it('stops an impossible score: over the part, below zero, not a whole or half point', () => {
    const t = parts[0]!
    expect(scoreProblem('76', t)).toBe('over')
    expect(scoreProblem('-1', t)).toBe('over')
    expect(scoreProblem('x', t)).toBe('over')
    expect(scoreProblem('27.3', t)).toBe('half')
    expect(scoreProblem('27.5', t)).toBeNull()
    expect(scoreProblem('', t)).toBeNull()
  })

  it('never counts an impossible score as in', () => {
    const bad = { components: { theory: '80', practical: '20' } }
    expect(isIn(bad, parts)).toBe(false)
    expect(badParts(bad, parts).map((p) => p.code)).toEqual(['theory'])
    expect(rowResult(bad, parts, policy)).toBeNull()
    expect(sheetCounts(['a', 'b'], { a: bad, b: { components: { theory: '60', practical: '20' } } }, parts)).toEqual({ in: 1, all: 2 })
  })

  it('counts an exempt row as in, with no result', () => {
    expect(isIn({ notTaking: true }, parts)).toBe(true)
    expect(rowResult({ notTaking: true }, parts, policy)).toBeNull()
  })

  it('totals a full row and grades it; a part under its passing score fails', () => {
    expect(rowResult({ components: { theory: '64', practical: '22' } }, parts, policy)).toMatchObject({ total: 86, letter: 'B', fail: false, gpa: 3 })
    const r = rowResult({ components: { theory: '40', practical: '25' } }, parts, policy)
    expect(r).toMatchObject({ total: 65, fail: true })
    expect(r?.under?.code).toBe('theory')
  })

  it('edits one part and reads it back', () => {
    const e = withTyped({ components: { theory: '1', practical: '2' } }, 'practical', '9')
    expect(typedOf(e, 'practical')).toBe('9')
    expect(typedOf(e, 'theory')).toBe('1')
    expect(typedOf(withTyped(undefined, WHOLE, '14'), WHOLE)).toBe('14')
    expect(partFilled(['a', 'b', 'c'], { a: e, b: { notTaking: true } }, 'theory')).toBe(2)
  })

  it('goes to the next book not in yet', () => {
    const edits = { a: { components: { theory: '1', practical: '1' } }, b: { components: { theory: '1', practical: '1' } } }
    expect(nextBook(['a', 'b', 'c', 'd'], 'a', edits, parts)).toBe('c')
    expect(nextBook(['a', 'b'], 'a', edits, parts)).toBe('b')
  })

  it('finds the middle score', () => {
    expect(middleScore([5, 1, 9, 7])).toBe(7)
    expect(middleScore([])).toBeNull()
  })

  it('picks the exam asked for, else the first in progress for the grade with this course', () => {
    const exam = (examId: string, status: string, gradeLevels: string[]) => ({ examId, status, gradeLevels }) as unknown as ExamResponseDto
    const paper = (courseId: string) => ({ examCourseId: `${courseId}-p`, courseId }) as ExamCourseResponseDto
    const exams = [exam('e1', 'scheduled', ['10']), exam('e2', 'in_progress', ['8']), exam('e3', 'in_progress', ['10'])]
    const papers = new Map([['e1', [paper('sci')]], ['e2', [paper('sci')]], ['e3', [paper('math'), paper('sci')]]])
    expect(pickPaper(exams, papers, { courseId: 'sci', gradeLevel: '10' })?.exam.examId).toBe('e3')
    expect(pickPaper(exams, papers, { courseId: 'sci', gradeLevel: '10' }, 'e1')?.paper.examCourseId).toBe('sci-p')
    expect(pickPaper(exams, papers, { courseId: 'art', gradeLevel: '10' })).toBeNull()
  })
})

describe('scores kept on the device', () => {
  it('never lie over a newer save: a row saved after it was typed here is dropped', async () => {
    const { keptOverSaved } = await import('../score-draft')
    const at = Date.parse('2027-02-10T15:00:00Z')
    const kept = { en1: { edit: { text: '12' }, at }, en2: { edit: { text: '14' }, at } }
    const saved = new Map([
      ['en1', { examScoreId: 's1', examCourseId: 'p', enrollmentId: 'en1', rawScore: 18, updatedAt: '2027-02-10T15:05:00Z' }],
      ['en2', { examScoreId: 's2', examCourseId: 'p', enrollmentId: 'en2', rawScore: 9, updatedAt: '2027-02-10T14:55:00Z' }],
    ])
    expect(Object.keys(keptOverSaved(kept, saved))).toEqual(['en2'])
  })

  it('come back after a reload for the same person', async () => {
    const { readKept, scoreDraftKey, writeKept } = await import('../score-draft')
    const key = scoreDraftKey('e1', 'p1', 's10a')
    writeKept(key, { en1: { edit: { components: { theory: '50', practical: '' } }, at: Date.now() } })
    expect(readKept(key).en1?.edit.components?.theory).toBe('50')
    writeKept(key, {})
    expect(localStorage.getItem(key)).toBeNull()
  })
})

describe('paper title', () => {
  it('reads "Science · 10 A" from the course, grade and section', async () => {
    const { paperTitle } = await import('../enter-scores')
    expect(paperTitle({ courseName: 'Science', gradeLevel: '10', sectionNumber: 'A' })).toBe('Science · 10 A')
    expect(paperTitle({ courseName: 'Science', gradeLevel: '10', sectionNumber: '10 A' })).toBe('Science · 10 A')
  })
})
