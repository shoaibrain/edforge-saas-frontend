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

export const EXAMS = [
  exam({ examId: 'mid', examName: 'Mid-term Exam', status: 'in_progress' }),
  exam({ examId: 'send', examName: 'Send-up Exam', examType: 'send_up', status: 'scheduled', startDate: day(4), endDate: day(8), gradeLevels: ['10'] }),
  exam({ examId: 'unit', examName: 'Unit Test 2', examType: 'unit_test', status: 'closed', resultGenerationStatus: 'generated', startDate: day(-20), endDate: day(-18) }),
  exam({ examId: 'final', examName: 'Final Exam', examType: 'final', status: 'draft', startDate: day(30), endDate: day(40) }),
]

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
