/**
 * When a school's exams run. One term's exams can be known three ways: the
 * exams themselves, the dates set on the term, and a block on the calendar.
 * The exams are the fullest answer, so the other two speak only where they
 * don't.
 */
import { spanOf, type YearBlock } from './closures'
import type { SchoolYear } from './school-year'

export interface ExamDates {
  id: string
  title: string
  start: string
  end?: string
}

const EXAM = new Set<string>(['exam_window', 'monthly_test'])
export const isExamBlock = (block: YearBlock) => block.blockDescriptor === 'exam_block' || EXAM.has(block.childEventType ?? '')

const meets = (a: ExamDates, b: ExamDates) => a.start <= (b.end ?? b.start) && b.start <= (a.end ?? a.start)

/** The exams as set up. A draft has no date anyone can rely on yet. */
export function examsOf({ exams }: Pick<SchoolYear, 'exams'>): (ExamDates & { term: string })[] {
  return (exams ?? [])
    .filter((exam) => exam.status !== 'draft')
    .map((exam) => ({ id: `exam:${exam.examId}`, title: exam.examName, term: exam.termId, ...spanOf(exam.startDate, exam.endDate) }))
}

/** Exam dates no exam speaks for yet. */
export function examWindowsOf(year: Pick<SchoolYear, 'exams' | 'terms' | 'blocks'>): ExamDates[] {
  const exams = examsOf(year)
  const windows = (year.terms ?? []).flatMap((term): ExamDates[] =>
    term.examStartDate && !exams.some((exam) => exam.term === term.termId)
      ? [{ id: `term-exams:${term.termId}`, title: `${term.name} exams`, ...spanOf(term.examStartDate, term.examEndDate ?? term.examStartDate) }]
      : [],
  )
  const known = [...exams, ...windows]
  const blocks = (year.blocks ?? [])
    .filter(isExamBlock)
    .map((block): ExamDates => ({ id: `exam-block:${block.blockId}`, title: block.blockName, ...spanOf(block.startDate, block.endDate) }))
    .filter((block) => !known.some((each) => meets(each, block)))
  return [...windows, ...blocks]
}
