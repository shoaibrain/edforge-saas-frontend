/**
 * The sample school's exams this year, as the approved Exams list draws them. An exam carries only the
 * figures a screen shows: a published exam's papers, for one, are not drawn, so `papersTotal` is absent
 * instead of made up.
 *
 * Test only: never import this from application code.
 */

import type { ExamResponseDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId } from '.'
import { at } from './day'

const GRADES = SAMPLE.school.gradeLevels
const grades = (from: string, to: string) => GRADES.slice(GRADES.indexOf(from), GRADES.indexOf(to) + 1)

interface DrawnExam {
  name: string
  type: ExamResponseDto['examType']
  status: ExamResponseDto['status']
  term: 0 | 1 | 2
  from: string
  /** Undrawn for the unit tests, which then end the day they start. */
  to?: string
  grades?: string[]
  papers?: number
  marked?: number
  published?: string
  cards?: number
}

/** The list as it is, in its drawn order: the newest first, the draft last. */
const THIS_YEAR: readonly DrawnExam[] = [
  { name: 'Winter term exams', type: 'terminal', status: 'scheduled', term: 1, from: '2027-02-12', to: '2027-02-22', grades: grades('6', '12'), papers: 31, marked: 0 },
  { name: 'Unit test 2', type: 'unit_test', status: 'in_progress', term: 1, from: '2027-01-28', grades: grades('8', '10'), papers: 54, marked: 47 },
  { name: 'Unit test 2', type: 'unit_test', status: 'closed', term: 1, from: '2027-01-28', grades: grades('3', '7'), papers: 22, marked: 22 },
  { name: 'Fall term exams', type: 'terminal', status: 'published', term: 0, from: '2026-11-16', to: '2026-11-20', grades: grades('6', '12'), published: '2026-12-04', cards: 293 },
  { name: 'Unit test 1', type: 'unit_test', status: 'published', term: 0, from: '2026-10-01', published: '2026-10-09' },
  { name: 'Finals', type: 'final', status: 'draft', term: 2, from: '2027-06-01', to: '2027-06-08' },
]

const BANDS = [[grades('1', '3'), 14], [grades('4', '5'), 12], [grades('6', '8'), 18], [grades('9', '10'), 16]] as const
/**
 * The `big` state's eleven more. The screen gives them two dates in turn, December 9 and January 27,
 * whatever their status, so a draft or a scheduled exam here can start in the past: that is the drawing.
 */
const MANY_MORE: readonly DrawnExam[] = [
  ...BANDS.map(([g, papers], i): DrawnExam => ({ name: 'Unit test 3', type: 'unit_test', term: 1, from: '', grades: g, papers, marked: papers, ...(i < 2 ? { status: 'published', published: '2027-01-29' } : { status: 'closed' }) })),
  ...BANDS.map(([g, papers]): DrawnExam => ({ name: 'Unit test 4', type: 'unit_test', status: 'draft', term: 1, from: '', grades: g, papers })),
  { name: 'Practice state test', type: 'pre_board', status: 'in_progress', term: 1, from: '', grades: grades('11', '12'), papers: 16, marked: 11 },
  { name: 'Practical exams', type: 'terminal', status: 'scheduled', term: 1, from: '', grades: grades('8', '12'), papers: 25, marked: 0 },
  { name: 'Spelling bee round 1', type: 'unit_test', status: 'published', term: 1, from: '', grades: grades('3', '7'), published: '2027-01-13' },
].map((e, i) => ({ ...e, from: i % 2 === 0 ? '2026-12-09' : '2027-01-27' }) as DrawnExam)

const toDto = (e: DrawnExam, i: number): ExamResponseDto => ({
  examId: relatedId(SAMPLE.school.id, `e8${String(i + 1).padStart(6, '0')}`), schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id,
  examName: e.name, academicYearId: SAMPLE.year.id, termId: SAMPLE.year.terms[e.term].id, examType: e.type, startDate: e.from, endDate: e.to ?? e.from, status: e.status,
  ...(e.grades && { gradeLevels: e.grades }),
  ...(e.papers !== undefined && { papersTotal: e.papers }), ...(e.marked !== undefined && { papersMarked: e.marked }),
  ...(['closed', 'published'].includes(e.status) && { resultGenerationStatus: 'generated' as const }),
  ...(e.published && { publishedAt: at(e.published, '15:00') }), ...(e.cards !== undefined && { resultCardsPublishedCount: e.cards }),
  version: 1, createdAt: at(SAMPLE.year.startDate, '08:00'), updatedAt: at(e.published ?? SAMPLE.now.date, '08:00'),
})

export const SAMPLE_EXAMS: readonly ExamResponseDto[] = THIS_YEAR.map(toDto)
export const MANY_EXAMS: readonly ExamResponseDto[] = [...THIS_YEAR, ...MANY_MORE].map(toDto)

/** Who the server lets read exams. The approved screen also draws a counselor, who has no `exams:view` there yet. */
const READS_EXAMS: ReadonlySet<string | undefined> = new Set([undefined, 'admin', 'principal', 'vice-principal', 'teacher'])
export const readsExams = (persona?: string) => READS_EXAMS.has(persona)

/**
 * The exams one person's list holds. A teacher gets no drafts, and no `papersMarked`: the server
 * counts only their own sections' papers for them, and no screen draws that figure.
 */
export function examsFor(persona: string | undefined, url: URL, all: readonly ExamResponseDto[] = SAMPLE_EXAMS): ExamResponseDto[] {
  const q = url.searchParams
  const is = (key: string, value: string) => !q.get(key) || q.get(key) === value
  return all
    .filter((e) => (persona !== 'teacher' || e.status !== 'draft') && is('academicYearId', e.academicYearId) && is('termId', e.termId) && is('examType', e.examType) && is('status', e.status))
    .map(({ papersMarked, ...e }) => (q.get('progress') === 'true' && persona !== 'teacher' && papersMarked !== undefined ? { ...e, papersMarked } : e))
}

/**
 * Setup attention for leaders: the winter term exams still have papers to write. `papersNotWritten`
 * and `papersWithoutWriter` are proposed (edforge #2426) and drawn only behind `acadExamWriters`.
 */
export function setupAttention() {
  const winter = SAMPLE_EXAMS[0]
  return {
    schoolId: SAMPLE.school.id, academicYearId: SAMPLE.year.id, checkedDates: [SAMPLE.now.date], unchecked: [],
    items: [{ kind: 'exam_not_ready', severity: 'check', examId: winter.examId, examName: winter.examName, startDate: winter.startDate, status: winter.status, papers: winter.papersTotal ?? 0, sections: [], papersNotWritten: 4, papersWithoutWriter: 4 }],
  }
}

/**
 * The signed-in teacher's own exam duties on a day (proposed, edforge #2534, behind `acadProctorDuties`):
 * Claire Greene proctors Grade 10 English in Room 208 when the winter term exams begin.
 */
export function ownProctorDuties(persona: string | undefined, date: string | null) {
  const winter = SAMPLE_EXAMS[0]
  const items = persona === 'teacher' && date === winter.startDate
    ? [{ sittingId: relatedId(winter.examId, 'd0000001'), examId: winter.examId, date, startTime: '10:00', endTime: '12:30', room: 'Room 208', gradeLevel: '10', subject: 'English', role: 'proctor' as const }]
    : []
  return { items }
}
