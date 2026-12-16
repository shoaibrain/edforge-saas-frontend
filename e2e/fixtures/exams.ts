/**
 * Wave-4 exams mock layer (plan §10.2): the year's exams, one per status plus
 * a failed generation and a draft without papers, their papers, scores spread
 * over several pages with the first page empty after the paper filter (R3),
 * result cards with NG cases, a default grading policy, the school's grade
 * codes and three grading periods placed around today so "ends today" and
 * "in 4 days" stay true whenever the suite runs.
 *
 * Writes go to an in-memory store, so a spec can schedule → start → close and
 * read the result back. Register AFTER mockAcademicsApi (later routes win).
 */
import type { Page, Route } from '@playwright/test'
import { E2E_TENANT } from './role-data.mjs'
import { schoolDay } from './school-day'

const { schoolId: SCHOOL_ID, academicYearId: AY_ID } = E2E_TENANT

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

/** A day relative to the run on the school's calendar (school-day.ts), so "ends today" is the page's today. */
export function isoDay(offsetDays = 0): string {
  return schoolDay(offsetDays)
}

export const EXAM_IDS = {
  firstTerminal: '11111111-1111-4111-8111-000000000001',
  unitTest: '11111111-1111-4111-8111-000000000002',
  secondTerminal: '11111111-1111-4111-8111-000000000003',
  midTerm: '11111111-1111-4111-8111-000000000004',
  sendUp: '11111111-1111-4111-8111-000000000005',
  final: '11111111-1111-4111-8111-000000000006',
  monthly: '11111111-1111-4111-8111-000000000007',
} as const

export const TERMS = [
  { termId: '22222222-2222-4222-8222-000000000001', name: 'Term 1', sequence: 1, startDate: isoDay(-200), endDate: isoDay(-101) },
  { termId: '22222222-2222-4222-8222-000000000002', name: 'Term 2', sequence: 2, startDate: isoDay(-100), endDate: isoDay(-30) },
  { termId: '22222222-2222-4222-8222-000000000003', name: 'Term 3', sequence: 3, startDate: isoDay(-29), endDate: isoDay(60), examStartDate: isoDay(20), examEndDate: isoDay(28) },
]
const T2 = TERMS[1]!.termId
const T3 = TERMS[2]!.termId

export const COURSES = [
  { courseId: '33333333-3333-4333-8333-000000000001', courseName: 'Mathematics', courseCode: 'MATH-9', subjectArea: 'mathematics', gradeLevels: ['9', '10'], credits: 5, courseType: 'core', requirement: 'compulsory', isActive: true, periodsPerWeek: 6, objectives: ['Solve linear equations'], description: 'Algebra, geometry and statistics.' },
  { courseId: '33333333-3333-4333-8333-000000000002', courseName: 'Science', courseCode: 'SCI-9', subjectArea: 'science', gradeLevels: ['9', '10'], credits: 5, courseType: 'core', requirement: 'compulsory', isActive: true },
  { courseId: '33333333-3333-4333-8333-000000000003', courseName: 'English', courseCode: 'ENG-9', subjectArea: 'english', gradeLevels: ['9', '10'], credits: 4, courseType: 'core', requirement: 'compulsory', isActive: true },
  { courseId: '33333333-3333-4333-8333-000000000004', courseName: 'Opt. Mathematics', courseCode: 'OPTM-10', subjectArea: 'mathematics', gradeLevels: ['10'], credits: 4, courseType: 'elective', requirement: 'optional', isActive: true },
].map((c) => ({ ...c, id: c.courseId, schoolId: SCHOOL_ID, createdAt: '2026-04-01T00:00:00.000Z', updatedAt: '2026-04-01T00:00:00.000Z' }))
const [MATH, SCI, ENG] = COURSES as [(typeof COURSES)[number], (typeof COURSES)[number], (typeof COURSES)[number]]

const enr = (n: number) => `44444444-4444-4444-8444-00000000000${n}`
export const ENROLMENTS = [
  { enrollmentId: enr(1), studentId: 'stu-aarav', studentName: 'Aarav Sharma', gradeLevel: '9', status: 'enrolled' },
  { enrollmentId: enr(2), studentId: 'stu-bhavna', studentName: 'Bhavna Poudel', gradeLevel: '9', status: 'enrolled' },
  { enrollmentId: enr(3), studentId: 'stu-chandra', studentName: 'Chandra Thapa', gradeLevel: '10', status: 'enrolled' },
].map((e) => ({ ...e, schoolId: SCHOOL_ID, academicYearId: AY_ID }))

type Exam = Record<string, unknown> & { examId: string; status: string; examName: string }

function baseExams(): Exam[] {
  const exam = (o: Partial<Exam> & { examId: string; examName: string; status: string }): Exam => ({
    schoolId: SCHOOL_ID,
    tenantId: E2E_TENANT.tenantId,
    academicYearId: AY_ID,
    termId: T3,
    examType: 'terminal',
    gradeLevels: ['9', '10'],
    startDate: isoDay(-5),
    endDate: isoDay(0),
    version: 1,
    createdAt: `${isoDay(-40)}T09:00:00.000Z`,
    updatedAt: `${isoDay(-3)}T09:00:00.000Z`,
    ...o,
  })
  return [
    exam({ examId: EXAM_IDS.firstTerminal, examName: 'First Terminal Exam', status: 'published', termId: T2, startDate: isoDay(-60), endDate: isoDay(-52), resultGenerationStatus: 'generated' }),
    exam({ examId: EXAM_IDS.unitTest, examName: 'Unit Test 2', examType: 'unit_test', status: 'closed', startDate: isoDay(-20), endDate: isoDay(-18), resultGenerationStatus: 'generated' }),
    exam({ examId: EXAM_IDS.secondTerminal, examName: 'Second Terminal Exam', status: 'closed', startDate: isoDay(-15), endDate: isoDay(-9), resultGenerationStatus: 'failed', lastGenerationError: 'raw lambda error text' }),
    exam({ examId: EXAM_IDS.midTerm, examName: 'Mid-term Exam', status: 'in_progress', startDate: isoDay(-5), endDate: isoDay(0) }),
    exam({ examId: EXAM_IDS.sendUp, examName: 'Send-up Exam', examType: 'send_up', status: 'scheduled', gradeLevels: ['10'], startDate: isoDay(4), endDate: isoDay(10) }),
    exam({ examId: EXAM_IDS.final, examName: 'Final Exam 2083', examType: 'final', status: 'draft', gradeLevels: ['9', '10'], startDate: isoDay(30), endDate: isoDay(40) }),
    exam({ examId: EXAM_IDS.monthly, examName: 'Monthly Test', examType: 'monthly_test', status: 'draft', gradeLevels: ['9'], startDate: isoDay(12), endDate: isoDay(12) }),
  ]
}

const paper = (examId: string, examCourseId: string, c: (typeof COURSES)[number], o: Record<string, unknown> = {}) => ({
  examCourseId,
  examId,
  schoolId: SCHOOL_ID,
  tenantId: E2E_TENANT.tenantId,
  courseId: c.courseId,
  courseName: c.courseName,
  courseCode: c.courseCode,
  maxMarks: 100,
  passingMarks: 35,
  creditHours: c.credits,
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...o,
})

const SPLIT = { components: [{ code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27 }, { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 9 }] }

function basePapers(): Record<string, ReturnType<typeof paper>[]> {
  const three = (examId: string, n: number) => [
    paper(examId, `55555555-5555-4555-8555-0000000${n}0001`, MATH),
    paper(examId, `55555555-5555-4555-8555-0000000${n}0002`, SCI, SPLIT),
    paper(examId, `55555555-5555-4555-8555-0000000${n}0003`, ENG),
  ]
  return {
    [EXAM_IDS.firstTerminal]: three(EXAM_IDS.firstTerminal, 1),
    [EXAM_IDS.unitTest]: three(EXAM_IDS.unitTest, 2),
    [EXAM_IDS.secondTerminal]: three(EXAM_IDS.secondTerminal, 3),
    [EXAM_IDS.midTerm]: three(EXAM_IDS.midTerm, 4),
    [EXAM_IDS.sendUp]: three(EXAM_IDS.sendUp, 5),
    [EXAM_IDS.final]: [],
    [EXAM_IDS.monthly]: [paper(EXAM_IDS.monthly, '55555555-5555-4555-8555-000000070001', MATH)],
  }
}

export const MID_MATH = '55555555-5555-4555-8555-000000040001'
export const MID_SCI = '55555555-5555-4555-8555-000000040002'

/** Mid-term scores, three pages; the first page is empty (the paper filter ran after the limit). */
function midTermScores() {
  const s = (id: string, paperId: string, enrollmentId: string, rawScore: number, extra: Record<string, unknown> = {}) => ({
    examScoreId: id,
    examId: EXAM_IDS.midTerm,
    examCourseId: paperId,
    enrollmentId,
    studentId: 'stu',
    schoolId: SCHOOL_ID,
    tenantId: E2E_TENANT.tenantId,
    rawScore,
    status: 'entered',
    enteredBy: 'u',
    version: 1,
    createdAt: `${isoDay(-1)}T10:00:00.000Z`,
    updatedAt: `${isoDay(-1)}T10:00:00.000Z`,
    ...extra,
  })
  return [
    [],
    [s('66666666-6666-4666-8666-000000000001', MID_MATH, enr(1), 62)],
    [s('66666666-6666-4666-8666-000000000002', MID_MATH, enr(3), 28), s('66666666-6666-4666-8666-000000000003', MID_SCI, enr(1), 70, { componentScores: { TH: 52, PR: 18 } })],
  ]
}

function card(o: Record<string, unknown>) {
  return {
    cardId: `77777777-7777-4777-8777-${String(o.n).padStart(12, '0')}`,
    tenantId: E2E_TENANT.tenantId,
    schoolId: SCHOOL_ID,
    examId: EXAM_IDS.unitTest,
    termId: T3,
    academicYearId: AY_ID,
    status: 'draft',
    isTerminalExam: false,
    version: 1,
    createdAt: `${isoDay(-17)}T10:00:00.000Z`,
    updatedAt: `${isoDay(-17)}T10:00:00.000Z`,
    ...o,
  }
}
const cs = (c: (typeof COURSES)[number], rawScore: number, grade: string, extra: Record<string, unknown> = {}) => ({
  courseId: c.courseId,
  examCourseId: `${c.courseId}-p`,
  courseName: c.courseName,
  rawScore,
  maxMarks: 100,
  passMarks: 35,
  grade,
  gpa: grade === 'NG' ? 0 : grade === 'A' ? 3.6 : 3.2,
  isPassing: grade !== 'NG',
  ...extra,
})

function baseCards() {
  return [
    card({ n: 1, enrollmentId: enr(1), studentId: 'stu-aarav', studentIdentity: { legalName: 'Aarav Sharma', gradeLevel: '9', emisStudentId: '2083-0041' }, courseScores: [cs(MATH, 82, 'A'), cs(SCI, 74, 'B+'), cs(ENG, 70, 'B+')], totalScore: 226, totalMaxMarks: 300, termGpa: 3.4, overallGrade: 'B+', percentage: 75.3, classRank: 1, classTeacherRemark: 'Steady work all term.' }),
    card({ n: 2, enrollmentId: enr(2), studentId: 'stu-bhavna', studentIdentity: { legalName: 'Bhavna Poudel', gradeLevel: '9', emisStudentId: '2083-0042' }, courseScores: [cs(MATH, 0, 'NG', { notGraded: true }), cs(SCI, 66, 'B'), cs(ENG, 71, 'B+')], totalScore: 137, totalMaxMarks: 300, termGpa: 2.1, overallGrade: 'C', percentage: 45.6, classRank: 3 }),
    card({ n: 3, enrollmentId: enr(3), studentId: 'stu-chandra', studentIdentity: { legalName: 'Chandra Thapa', gradeLevel: '10', emisStudentId: '2083-0043' }, courseScores: [cs(MATH, 58, 'B'), cs(SCI, 40, 'NG', { isTerminalFail: true, components: [{ code: 'TH', label: 'Theory', fullMarks: 75, passMarks: 27, obtained: 20, pass: false }, { code: 'PR', label: 'Practical', fullMarks: 25, passMarks: 9, obtained: 20, pass: true }] }), cs(ENG, 65, 'B')], totalScore: 163, totalMaxMarks: 300, termGpa: 2.4, overallGrade: 'C+', percentage: 54.3, classRank: 2 }),
  ]
}

export interface ExamsMockState {
  exams: Exam[]
  papers: Record<string, ReturnType<typeof paper>[]>
  cards: ReturnType<typeof card>[]
  writes: Array<{ method: string; path: string; body: unknown }>
  publishCalls: number
}

export interface ExamsMockOptions {
  /** Every school role refused on exams (today, before B1): the list answers 403. */
  refuse?: boolean
  /** One bulk score route answers 409 BULK_PARTIAL_RETRY_NOT_SUPPORTED. */
  bulkConflict?: boolean
}

const pathOf = (route: Route) => new URL(route.request().url()).pathname.replace(/^\/api/, '')

export async function mockExamsApi(page: Page, opts: ExamsMockOptions = {}): Promise<ExamsMockState> {
  const state: ExamsMockState = { exams: baseExams(), papers: basePapers(), cards: baseCards(), writes: [], publishCalls: 0 }
  const scorePages = midTermScores()
  const record = (route: Route) => state.writes.push({ method: route.request().method(), path: pathOf(route), body: route.request().postDataJSON?.() ?? null })

  await page.route(`**/api/schools/${SCHOOL_ID}`, (r) =>
    r.fulfill(json({ schoolId: SCHOOL_ID, schoolName: E2E_TENANT.schoolName, enabledGradeLevels: ['PG', 'NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], gradeRange: { start: 'PG', end: '10' } })),
  )
  await page.route('**/api/schools/*/academic-years/*/grading-periods**', (r) =>
    r.fulfill(json({ items: TERMS.map((t) => ({ ...t, periodId: t.termId, yearId: AY_ID, schoolId: SCHOOL_ID, periodType: 'term', isCurrent: t.sequence === 3, createdAt: '', updatedAt: '' })) })),
  )
  await page.route('**/api/academics/grading-policies**', (r) =>
    r.fulfill(json({ items: [{ policyId: 'policy-default', schoolId: SCHOOL_ID, policyName: 'PABSON letter grades', schemeType: 'letter_gpa', isDefault: true, isActive: true, letterGrades: [], divisions: [] }] })),
  )
  await page.route('**/api/academics/courses?**', (r) => r.fulfill(json({ items: COURSES, hasMore: false, total: COURSES.length })))
  await page.route('**/api/academics/courses/*', (r) => {
    if (r.request().method() !== 'GET') return r.fallback()
    const id = pathOf(r).split('/').pop()
    const c = COURSES.find((x) => x.courseId === id)
    return c ? r.fulfill(json(c)) : r.fulfill(json({ message: 'Not found' }, 404))
  })
  await page.route('**/api/academics/schools/*/years/*/enrollments?**', (r) => {
    const grade = new URL(r.request().url()).searchParams.get('gradeLevel')
    const items = ENROLMENTS.filter((e) => !grade || e.gradeLevel === grade)
    return r.fulfill(json({ items, hasMore: false, total: items.length }))
  })
  await page.route('**/api/academics/schools/*/years/*/enrollments/summary**', (r) =>
    r.fulfill(json({ totalEnrolled: 3, byGradeLevel: { '9': 2, '10': 1 }, byStatus: { enrolled: 3 } })),
  )

  // Exams: specific routes are registered after the general ones so they win.
  await page.route('**/api/academics/exams?**', (r) => {
    if (r.request().method() === 'POST') return r.fallback()
    if (opts.refuse) return r.fulfill(json({ statusCode: 403, message: 'Forbidden resource' }, 403))
    const cursor = new URL(r.request().url()).searchParams.get('cursor')
    // List items carry their paper count, as the server's do (#1612).
    // ...and, once results are built, their result-card counts by status (#976 QA P1-1).
    const cardCounts = (examId: string) => {
      const cards = state.cards.filter((c) => c.examId === examId)
      return { resultCardsDraftCount: cards.filter((c) => c.status === 'draft').length, resultCardsPublishedCount: cards.filter((c) => c.status === 'published').length }
    }
    const listed = state.exams.map((e) => ({ ...e, papersTotal: (state.papers[e.examId] ?? []).length, ...(e.resultGenerationStatus === 'generated' ? cardCounts(e.examId) : {}) }))
    // Two pages: the first short page must not end the read.
    return cursor ? r.fulfill(json({ items: listed.slice(3), hasMore: false })) : r.fulfill(json({ items: listed.slice(0, 3), hasMore: true, lastEvaluatedKey: 'page-2' }))
  })
  await page.route('**/api/academics/exams', (r) => {
    if (r.request().method() !== 'POST') return r.fallback()
    record(r)
    const body = r.request().postDataJSON() as Record<string, unknown>
    const created: Exam = { ...body, examId: `11111111-1111-4111-8111-9${String(state.exams.length).padStart(11, '0')}`, status: 'draft', version: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Exam
    state.exams.push(created)
    state.papers[created.examId] = []
    return r.fulfill(json(created, 201))
  })
  await page.route('**/api/academics/exams/*', (r) => {
    const id = pathOf(r).split('/').pop()!
    const exam = state.exams.find((e) => e.examId === id)
    const method = r.request().method()
    if (method === 'GET') return exam ? r.fulfill(json(exam)) : r.fulfill(json({ message: 'Not found' }, 404))
    record(r)
    if (method === 'DELETE') {
      state.exams = state.exams.filter((e) => e.examId !== id)
      return r.fulfill({ status: 204, body: '' })
    }
    if (method === 'PATCH' && exam) {
      Object.assign(exam, r.request().postDataJSON(), { version: Number(exam.version) + 1, updatedAt: new Date().toISOString() })
      return r.fulfill(json(exam))
    }
    return r.fallback()
  })
  await page.route('**/api/academics/exams/exam-pattern**', (r) => r.fulfill(json({ archetype: 'PABSON', examPattern: ['unit_test', 'terminal', 'send_up', 'pre_board', 'final'] })))
  await page.route('**/api/academics/exams/*/status**', (r) => {
    record(r)
    const id = pathOf(r).split('/')[3]
    const exam = state.exams.find((e) => e.examId === id)
    if (!exam) return r.fulfill(json({ message: 'Not found' }, 404))
    const { targetStatus } = r.request().postDataJSON() as { targetStatus: string }
    exam.status = targetStatus
    exam.version = Number(exam.version) + 1
    exam.updatedAt = new Date().toISOString()
    if (targetStatus === 'closed') exam.resultGenerationStatus = 'pending'
    return r.fulfill(json(exam))
  })
  await page.route('**/api/academics/exams/*/courses**', (r) => {
    const id = pathOf(r).split('/')[3]!
    if (r.request().method() === 'GET') return r.fulfill(json({ items: state.papers[id] ?? [], hasMore: false }))
    record(r)
    const body = r.request().postDataJSON() as Record<string, unknown>
    const c = COURSES.find((x) => x.courseId === body.courseId) ?? MATH
    const created = paper(id, `55555555-5555-4555-8555-9${String(Date.now()).slice(-11)}`, c, body)
    state.papers[id] = [...(state.papers[id] ?? []), created]
    return r.fulfill(json(created, 201))
  })
  await page.route('**/api/academics/exams/*/courses/*', (r) => {
    record(r)
    const [, , , examId, , paperId] = pathOf(r).split('/')
    const list = state.papers[examId!] ?? []
    if (r.request().method() === 'DELETE') {
      state.papers[examId!] = list.filter((p) => p.examCourseId !== paperId)
      return r.fulfill({ status: 204, body: '' })
    }
    const p = list.find((x) => x.examCourseId === paperId)
    if (p) Object.assign(p, r.request().postDataJSON())
    return r.fulfill(json(p ?? {}))
  })
  await page.route('**/api/academics/exams/*/scores?**', (r) => {
    const id = pathOf(r).split('/')[3]
    if (id !== EXAM_IDS.midTerm) return r.fulfill(json({ items: [], hasMore: false }))
    const cursor = new URL(r.request().url()).searchParams.get('cursor')
    const i = cursor ? Number(cursor.replace('p', '')) : 0
    const last = i >= scorePages.length - 1
    return r.fulfill(json({ items: scorePages[i] ?? [], hasMore: !last, lastEvaluatedKey: last ? undefined : `p${i + 1}` }))
  })
  await page.route('**/api/academics/exams/*/scores/bulk**', (r) => {
    record(r)
    if (opts.bulkConflict) return r.fulfill(json({ statusCode: 409, code: 'BULK_PARTIAL_RETRY_NOT_SUPPORTED', message: 'Conflict' }, 409))
    const body = r.request().postDataJSON() as { correlationId: string; scores: Array<Record<string, unknown>> }
    const last = scorePages[scorePages.length - 1]!
    for (const s of body.scores) last.push({ examScoreId: `66666666-6666-4666-8666-9${String(last.length).padStart(11, '0')}`, examId: EXAM_IDS.midTerm, ...s, version: 1, updatedAt: new Date().toISOString() } as never)
    return r.fulfill(json({ correlationId: body.correlationId, examId: EXAM_IDS.midTerm, totalScores: body.scores.length, totalCreated: body.scores.length, totalSkipped: 0, totalFailed: 0, chunks: [], alreadyProcessed: false }, 201))
  })
  await page.route('**/api/academics/exams/*/scores/*', (r) => {
    if (r.request().method() !== 'PATCH') return r.fallback()
    record(r)
    return r.fulfill(json({ ...(r.request().postDataJSON() as object), version: 2 }))
  })

  await page.route('**/api/academics/result-cards?**', (r) => {
    const examId = new URL(r.request().url()).searchParams.get('examId')
    const items = state.cards.filter((c) => c.examId === examId)
    return r.fulfill(json({ items, hasMore: false, total: items.length }))
  })
  await page.route('**/api/academics/result-cards/*', (r) => {
    const id = pathOf(r).split('/').pop()
    const c = state.cards.find((x) => x.cardId === id)
    return c ? r.fulfill(json(c)) : r.fulfill(json({ message: 'Not found' }, 404))
  })
  await page.route('**/api/academics/result-cards/*/*', (r) => {
    record(r)
    const [, , , cardId, action] = pathOf(r).split('/')
    const c = state.cards.find((x) => x.cardId === cardId)
    if (!c) return r.fulfill(json({ message: 'Not found' }, 404))
    if (action === 'publish') {
      state.publishCalls++
      Object.assign(c, { status: 'published', publishedAt: new Date().toISOString() })
    } else Object.assign(c, r.request().postDataJSON())
    return r.fulfill(json(c))
  })

  return state
}
