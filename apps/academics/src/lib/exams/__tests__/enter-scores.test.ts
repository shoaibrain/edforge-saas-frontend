import { describe, expect, it } from 'vitest'
import type { ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { badParts, isIn, middleScore, nextBook, partFilled, partsOf, pickPaper, rowTotal, scoreProblem, sheetCounts, typedOf, withTyped, WHOLE } from '../enter-scores'

const split = { examCourseId: 'p1', maxMarks: 100, passingMarks: 60, components: [{ code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 45 }, { code: 'practical', fullMarks: 25, passMarks: 15 }] }
const parts = partsOf(split, 'Score')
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
    expect(rowTotal(bad, parts)).toBeNull()
    expect(sheetCounts(['a', 'b'], { a: bad, b: { components: { theory: '60', practical: '20' } } }, parts)).toEqual({ in: 1, all: 2 })
  })

  it('counts an exempt row as in, with no result', () => {
    expect(isIn({ notTaking: true }, parts)).toBe(true)
    expect(rowTotal({ notTaking: true }, parts)).toBeNull()
  })

  it('totals a full row', () => {
    expect(rowTotal({ components: { theory: '64', practical: '22' } }, parts)).toBe(86)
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
  it('compare versions, not clocks: held rows drop, rows typed over a row that changed clash', async () => {
    const { sortKept } = await import('../score-draft')
    const row = (text: string, version: number | null) => ({ edit: { text }, version, at: 0 })
    const score = (id: string, rawScore: number, version: number) => [id, { examScoreId: `s-${id}`, examCourseId: 'p', enrollmentId: id, rawScore, version }] as const
    const kept = { en1: row('12', 1), en2: row('14', 1), en3: row('9', null), en4: row('7', null) }
    const saved = new Map([score('en1', 18, 2), score('en2', 9, 1), score('en3', 9, 1)])
    const { unsent, clashed } = sortKept(kept, saved, (s, edit) => String(s.rawScore) === edit.text)
    expect(Object.keys(unsent)).toEqual(['en2', 'en4'])
    expect(Object.keys(clashed)).toEqual(['en1'])
  })

  it('come back after a reload for the same person', async () => {
    const { readKept, scoreDraftKey, writeKept } = await import('../score-draft')
    const key = scoreDraftKey('e1', 'p1', 's10a')
    writeKept(key, { en1: { edit: { components: { theory: '50', practical: '' } }, version: null, at: Date.now() } })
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
