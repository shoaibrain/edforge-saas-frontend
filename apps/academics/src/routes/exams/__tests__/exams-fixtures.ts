/** Shared API fixtures for the wave-4 exam page tests (mocked at lib/api). */
import { AxiosError, type AxiosResponse } from 'axios'
import type { UserIdentity } from '@edforge/types'

export const TODAY = new Date().toISOString().slice(0, 10)
const DAY = 86_400_000
export const day = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)

export const TERMS = [
  { termId: 't1', name: 'Term 1', sequence: 1, startDate: day(-200), endDate: day(-101) },
  { termId: 't3', name: 'Term 3', sequence: 3, startDate: day(-30), endDate: day(60) },
]

export const exam = (o: Record<string, unknown> & { examId: string; examName: string; status: string }) => ({
  schoolId: 'school-1',
  academicYearId: 'y1',
  termId: 't3',
  examType: 'terminal',
  gradeLevels: ['9', '10'],
  startDate: day(-5),
  endDate: day(0),
  version: 1,
  createdAt: `${day(-20)}T00:00:00.000Z`,
  updatedAt: `${day(-2)}T00:00:00.000Z`,
  ...o,
})

/** List items carry `papersTotal`, as the server's do (#1612); it matches PAPERS. */
export const EXAMS = [
  exam({ examId: 'mid', examName: 'Mid-term Exam', status: 'in_progress', papersTotal: 2 }),
  exam({ examId: 'send', examName: 'Send-up Exam', examType: 'send_up', status: 'scheduled', startDate: day(4), endDate: day(8), gradeLevels: ['10'], papersTotal: 1 }),
  exam({ examId: 'unit', examName: 'Unit Test 2', examType: 'unit_test', status: 'closed', resultGenerationStatus: 'generated', startDate: day(-20), endDate: day(-18), papersTotal: 1 }),
  exam({ examId: 'final', examName: 'Final Exam', examType: 'final', status: 'draft', startDate: day(30), endDate: day(40), papersTotal: 0 }),
]

/**
 * A year with every bucket for the S4-05 request-log tests: a draft with no
 * papers and one with papers, two closed exams with results built (3 and 2
 * draft cards), one still building, one published and one entering marks.
 */
export const BUCKET_EXAMS = [
  exam({ examId: 'd-empty', examName: 'Monthly Test', examType: 'unit_test', status: 'draft', startDate: day(30), endDate: day(30), papersTotal: 0 }),
  exam({ examId: 'd-full', examName: 'Final Exam', examType: 'final', status: 'draft', startDate: day(40), endDate: day(45), papersTotal: 4 }),
  exam({ examId: 'c-built-1', examName: 'Unit Test 2', examType: 'unit_test', status: 'closed', resultGenerationStatus: 'generated', startDate: day(-20), endDate: day(-18), papersTotal: 3, resultCardsDraftCount: 3, resultCardsPublishedCount: 0 }),
  exam({ examId: 'c-built-2', examName: 'Unit Test 3', examType: 'unit_test', status: 'closed', resultGenerationStatus: 'generated', startDate: day(-16), endDate: day(-14), papersTotal: 3, resultCardsDraftCount: 2, resultCardsPublishedCount: 1 }),
  exam({ examId: 'c-pending', examName: 'Unit Test 4', examType: 'unit_test', status: 'closed', resultGenerationStatus: 'pending', startDate: day(-12), endDate: day(-11), updatedAt: new Date().toISOString(), papersTotal: 3 }),
  exam({ examId: 'pub', examName: 'First Terminal Exam', status: 'published', resultGenerationStatus: 'generated', startDate: day(-25), endDate: day(-22), publishedAt: `${day(-21)}T06:00:00.000Z`, papersTotal: 5, resultCardsDraftCount: 0, resultCardsPublishedCount: 5 }),
  exam({ examId: 'mid', examName: 'Mid-term Exam', status: 'in_progress', papersTotal: 2 }),
]

const BUCKET_DRAFT_CARDS: Record<string, number> = { 'c-built-1': 3, 'c-built-2': 2 }

/** BUCKET_EXAMS as an older server lists them: no result-card counts on the items. */
export const BUCKET_EXAMS_UNCOUNTED = BUCKET_EXAMS.map((e) => {
  const { resultCardsDraftCount: _d, resultCardsPublishedCount: _p, ...rest } = e as typeof e & { resultCardsDraftCount?: number; resultCardsPublishedCount?: number }
  return rest
})

/**
 * Serves BUCKET_EXAMS on one page, their draft-card counts on the items
 * (#976 QA P1-1). It still answers a result-cards read, so a read the list
 * should not make shows up in `examReads`.
 */
export function bucketsApi(url: string, params?: Record<string, unknown>, exams: readonly unknown[] = BUCKET_EXAMS) {
  if (url === '/academics/exams') return { items: exams, hasMore: false }
  if (url === '/academics/result-cards') {
    const examId = String(params?.examId)
    const items = Array.from({ length: BUCKET_DRAFT_CARDS[examId] ?? 0 }, (_, i) => ({ cardId: `${examId}-card-${i}`, examId, schoolId: 'school-1', status: 'draft' }))
    return { items, hasMore: false }
  }
  return undefined
}

/** Who read what, from an apiGet mock: the year's exams, papers and result cards. */
export function examReads(calls: ReadonlyArray<readonly unknown[]>) {
  const urls = calls.map(([url]) => String(url))
  return {
    examLists: urls.filter((u) => u === '/academics/exams').length,
    paperReads: urls.filter((u) => /^\/academics\/exams\/[^/]+\/courses$/.test(u)).length,
    resultCards: calls.filter(([url]) => url === '/academics/result-cards').map(([, p]) => String((p as Record<string, unknown>)?.examId)).sort(),
  }
}

export const PAPERS: Record<string, unknown[]> = {
  mid: [
    { examCourseId: 'p-math', examId: 'mid', courseId: 'c-math', courseName: 'Mathematics', courseCode: 'MATH', maxMarks: 100, passingMarks: 35, creditHours: 5, version: 1 },
    { examCourseId: 'p-sci', examId: 'mid', courseId: 'c-sci', courseName: 'Science', courseCode: 'SCI', maxMarks: 100, passingMarks: 36, creditHours: 5, version: 1, components: [{ code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27 }, { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 9 }] },
  ],
  send: [{ examCourseId: 'p-s1', examId: 'send', courseId: 'c-math', courseName: 'Mathematics', maxMarks: 100, passingMarks: 35, version: 1 }],
  unit: [{ examCourseId: 'p-u1', examId: 'unit', courseId: 'c-math', courseName: 'Mathematics', maxMarks: 100, passingMarks: 35, version: 1 }],
  final: [],
}

export const COURSES = [
  { courseId: 'c-math', courseName: 'Mathematics', courseCode: 'MATH', gradeLevels: ['9', '10'], credits: 5, isActive: true, subjectArea: 'mathematics' },
  { courseId: 'c-sci', courseName: 'Science', courseCode: 'SCI', gradeLevels: ['9', '10'], credits: 5, isActive: true, subjectArea: 'science' },
  { courseId: 'c-opt', courseName: 'Opt. Mathematics', courseCode: 'OPT', gradeLevels: ['10'], credits: 4, isActive: true, subjectArea: 'mathematics' },
]

export const refused = () =>
  new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined, undefined, { status: 403, data: { statusCode: 403, message: 'Forbidden resource' } } as AxiosResponse)

export const userAs = (role: string, globalRole = 'TenantUser') => ({ id: 'user-1', globalRole, tenantId: 't-1', assignments: { 'school-1': role } }) as unknown as UserIdentity

/** A router for apiGet keyed by URL; return undefined to fall through to `{ items: [] }`. */
export function examsApi(over: (url: string, params?: Record<string, unknown>) => unknown = () => undefined) {
  return async (url: string, params?: Record<string, unknown>) => {
    const hit = over(url, params)
    if (hit !== undefined) {
      if (hit instanceof Error) throw hit
      return hit
    }
    if (url === '/schools/school-1/academic-years/current') return { yearId: 'y1', name: '2083', startDate: day(-200), endDate: day(160) }
    if (url.endsWith('/grading-periods')) return { items: TERMS }
    if (url === '/schools/school-1') return { schoolId: 'school-1', enabledGradeLevels: ['NUR', 'LKG', '1', '2', '9', '10', 'KG-X'] }
    if (url === '/academics/exams/exam-pattern') return { archetype: 'PABSON', examPattern: ['unit_test', 'terminal', 'send_up', 'pre_board', 'final'] }
    if (url === '/academics/exams') return params?.cursor ? { items: EXAMS.slice(2), hasMore: false } : { items: EXAMS.slice(0, 2), hasMore: true, lastEvaluatedKey: 'c2' }
    const examMatch = url.match(/^\/academics\/exams\/([^/]+)$/)
    if (examMatch) return EXAMS.find((e) => e.examId === examMatch[1])
    const papers = url.match(/^\/academics\/exams\/([^/]+)\/courses$/)
    if (papers) return { items: PAPERS[papers[1]!] ?? [] }
    if (url === '/academics/grading-policies') return { items: [{ policyId: 'pol', policyName: 'PABSON letter grades', schemeType: 'letter_gpa', isDefault: true, isActive: true }] }
    if (url === '/academics/courses') return { items: COURSES, hasMore: false }
    if (url === '/academics/result-cards') return { items: [], hasMore: false }
    return { items: [] }
  }
}
