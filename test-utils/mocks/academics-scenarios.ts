/**
 * MSW scenarios for every Academics screen state in the approved review.
 *
 * A scenario is named `<manifest screen id>:<state>` (`academics-students-list:default`,
 * `academics-classes-list:empty`), the naming the coverage table in the Academics
 * plan expects. Each one is a set of handlers over the review school
 * (test-utils/fixtures/review-school.ts) in the API's own response shapes.
 *
 *   server.use(...academicsScenario('academics-students-list:big'))
 *   useAcademicsScenario(server, 'academics-classes-list:empty')
 *
 * States whose screen needs a backend that does not exist yet are NOT faked:
 * they are listed in `pending` with the reason, and have no handlers.
 *
 * Test only: never import this from application code.
 */

import { http, HttpResponse, delay, type HttpHandler } from 'msw'
import type { SetupServer } from 'msw/node'
import {
  absentToday,
  buildReviewSchool,
  REVIEW_EXAMS,
  REVIEW_IDS,
  REVIEW_SCHOOL,
  REVIEW_SCHOOL_BIG,
  REVIEW_TODAY,
  reviewUuid,
  SECOND_TERMINAL,
  SECOND_TERMINAL_PAPERS,
  studentsOf,
  UNIT_TEST_2_PAPERS,
  type ReviewPaper,
  type ReviewSchool,
} from '../fixtures/review-school'
import {
  academicYear,
  attendanceOverview,
  backlog,
  classPeriods,
  courseDto,
  dailySummary,
  enrollmentDto,
  examCourseDto,
  examDto,
  examScoreDtos,
  gradingPeriods,
  locationDto,
  movements,
  resultCardDtos,
  reviewBell,
  rosterDto,
  schoolCalendar,
  sectionAttendanceDto,
  sectionAttendanceRange,
  sectionDto,
  sectionsSummary,
  studentDto,
  studentListItem,
  subjectSectionDtos,
  timetabledSections,
} from '../fixtures/review-school-api'
import { recordCards, studentAssociations, studentAttendance, studentProfileDto } from '../fixtures/review-student-record'

const A = '/api/academics'

export type ScenarioName = string

export const EMPTY_SCHOOL: ReviewSchool = { ...buildReviewSchool(), sections: [], students: [], exams: [], courses: [], papers: [] }

// ---------------------------------------------------------------------------
// The API's error envelope: { statusCode, errorCode, code, message, timestamp, requestId, path }.

function failure(status: number, errorCode: string, code: string, message: string, path: string) {
  return HttpResponse.json({ statusCode: status, errorCode, code, message, timestamp: '2026-12-16T04:35:00.000Z', requestId: 'req-review-0001', path }, { status })
}
const serverError = (path: string) => failure(500, 'Internal Server Error', 'INTERNAL_ERROR', 'Something went wrong on our side. Try again in a moment.', path)
const forbidden = (path: string) => failure(403, 'Forbidden', 'FORBIDDEN', 'You do not have access to this.', path)
const notFound = (path: string) => failure(404, 'Not Found', 'NOT_FOUND', 'That record was not found.', path)

function page<T>(rows: readonly T[], url: URL, fallbackLimit = 50) {
  const limit = Number(url.searchParams.get('limit') ?? fallbackLimit) || fallbackLimit
  const start = Number(url.searchParams.get('cursor') ?? 0) || 0
  const end = start + Math.max(1, limit)
  const hasMore = end < rows.length
  return {
    items: rows.slice(start, end),
    hasMore,
    ...(hasMore ? { lastEvaluatedKey: String(end) } : {}),
    ...(url.searchParams.get('total') === 'true' ? { total: rows.length } : {}),
  }
}

const csv = (url: URL, key: string) => (url.searchParams.get(key) ?? '').split(',').filter(Boolean)

// ---------------------------------------------------------------------------
// The read handlers every usual screen shares.

interface ReadOptions {
  scores?: 'partial' | 'full' | 'absent' | 'none'
  classwork?: boolean
  attendanceSaved?: boolean
  recordStudent?: 'review'
  cards?: 'draft' | 'published'
  /** The sections list answers as the API does without a filter: every section of the year, register and subject. */
  allSections?: boolean
}

function contextHandlers(school: ReviewSchool): HttpHandler[] {
  return [
    http.get('/api/schools/:schoolId/academic-years/current', () => HttpResponse.json(academicYear())),
    http.get('/api/schools/:schoolId/academic-years', () => HttpResponse.json([academicYear()])),
    http.get('/api/schools/:schoolId/academic-years/:yearId/grading-periods', () => HttpResponse.json(gradingPeriods())),
    http.get('/api/schools/:schoolId/locations', () => HttpResponse.json({ items: school.sections.map(locationDto), hasMore: false })),
    http.get('/api/schools/:schoolId/class-periods', () => HttpResponse.json(classPeriods())),
  ]
}

function papersOf(examId: string): readonly ReviewPaper[] {
  return examId === SECOND_TERMINAL.id ? SECOND_TERMINAL_PAPERS : examId === REVIEW_EXAMS[1].id ? UNIT_TEST_2_PAPERS : []
}

function readHandlers(school: ReviewSchool, o: ReadOptions = {}): HttpHandler[] {
  const students = school.students
  const sectionRows = school.sections.map((s) => sectionDto(s))
  const away = new Set(school.sections.flatMap((s) => [...absentToday(s, studentsOf(school, s))]))
  const recordOf = (id: string) => (o.recordStudent === 'review' ? students.find((s) => s.state === 'review') : students.find((s) => s.id === id))
  return [
    ...contextHandlers(school),

    http.get(`${A}/students`, ({ request }) => {
      const url = new URL(request.url)
      const statuses = csv(url, 'status')
      const sectionIds = csv(url, 'sectionId')
      const grade = url.searchParams.get('gradeLevel')
      const q = (url.searchParams.get('search') ?? '').trim().toLowerCase()
      let rows = students.filter(
        (s) =>
          (!statuses.length || statuses.includes(s.state === 'left' ? 'withdrawn' : 'active')) &&
          (!sectionIds.length || sectionIds.includes(s.sectionId)) &&
          (!grade || s.gradeKey === grade) &&
          (url.searchParams.get('absentToday') !== 'true' || away.has(s.id)) &&
          (!q || s.fullName.toLowerCase().includes(q) || s.studentNumber.toLowerCase().includes(q) || s.guardian.name.toLowerCase().includes(q)),
      )
      if (url.searchParams.get('sort') === 'name') rows = [...rows].sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id))
      return HttpResponse.json(page(rows.map((s) => studentListItem(school, s)), url))
    }),
    http.get(`${A}/students/duplicate-candidates`, () => HttpResponse.json({ items: [], hasMore: false })),
    http.get(`${A}/schools/:schoolId/movements`, () => HttpResponse.json(movements(school))),
    http.post(`${A}/students/check-duplicate`, () => HttpResponse.json({ hasDuplicates: false, matches: [] })),
    http.get(`${A}/students/:studentId`, ({ params, request }) => {
      const wanted = recordOf(params.studentId as string)
      return wanted ? HttpResponse.json(studentDto(wanted)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/students/:studentId/profile`, ({ params, request }) => {
      const wanted = recordOf(params.studentId as string)
      return wanted ? HttpResponse.json(studentProfileDto(school, wanted)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/students/:studentId/student-school-associations`, ({ params, request }) => {
      const wanted = recordOf(params.studentId as string)
      return wanted ? HttpResponse.json(studentAssociations(wanted)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/attendance/student/:studentId`, ({ params, request }) => {
      const url = new URL(request.url)
      const wanted = recordOf(params.studentId as string)
      return wanted ? HttpResponse.json(studentAttendance(wanted, url.searchParams.get('startDate') ?? REVIEW_TODAY, url.searchParams.get('endDate') ?? REVIEW_TODAY)) : notFound(url.pathname)
    }),
    http.get(`${A}/attendance/school-calendar`, ({ request }) => {
      const url = new URL(request.url)
      return HttpResponse.json(schoolCalendar(url.searchParams.get('from') ?? REVIEW_TODAY, url.searchParams.get('to') ?? REVIEW_TODAY))
    }),

    http.get(`${A}/sections/summary`, () => HttpResponse.json(sectionsSummary(school))),
    http.get(`${A}/sections`, ({ request }) => {
      const url = new URL(request.url)
      const subject = url.searchParams.get('keepsDailyRegister') === 'false'
      const teacherId = url.searchParams.get('teacherId')
      const rows = subject ? subjectSectionDtos(school) : o.allSections ? [...sectionRows, ...subjectSectionDtos(school)] : sectionRows
      return HttpResponse.json(page(teacherId ? rows.filter((s) => s.primaryTeacherId === teacherId) : rows, url, 200))
    }),
    http.get(`${A}/sections/:sectionId/students`, ({ params, request }) => {
      const s = school.sections.find((x) => x.sectionId === params.sectionId)
      return s ? HttpResponse.json(rosterDto(school, s)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/sections/:sectionId`, ({ params, request }) => {
      const s = school.sections.find((x) => x.sectionId === params.sectionId)
      return s ? HttpResponse.json(sectionDto(s)) : notFound(new URL(request.url).pathname)
    }),

    http.get(`${A}/section-attendance`, ({ request }) => {
      const s = school.sections.find((x) => x.sectionId === new URL(request.url).searchParams.get('sectionId'))
      if (!s) return HttpResponse.json({ items: [], hasMore: false })
      return HttpResponse.json(sectionAttendanceDto(school, o.attendanceSaved ? { ...s, present: s.present ?? s.students } : s))
    }),
    http.post(`${A}/section-attendance/bulk`, async ({ request }) => {
      const body = (await request.json()) as { sectionId: string; records?: unknown[] }
      const n = body.records?.length ?? 0
      return HttpResponse.json({ success: true, date: REVIEW_TODAY, schoolId: REVIEW_IDS.schoolId, sectionId: body.sectionId, totalProcessed: n, recordsCreated: n, recordsUpdated: 0, errors: [] })
    }),
    http.get(`${A}/attendance/overview`, () => HttpResponse.json(attendanceOverview(school))),
    http.get(`${A}/attendance/school-calendar`, ({ request }) => {
      const url = new URL(request.url)
      return HttpResponse.json(schoolCalendar(url.searchParams.get('from') ?? REVIEW_TODAY, url.searchParams.get('to') ?? REVIEW_TODAY))
    }),
    http.get(`${A}/attendance/summary`, ({ request }) => HttpResponse.json(new URL(request.url).searchParams.get('view') === 'backlog' ? backlog() : dailySummary(school))),
    http.get(`${A}/dashboard/overview`, () => {
      const byGrade: Record<string, number> = {}
      for (const s of students) byGrade[s.gradeKey] = (byGrade[s.gradeKey] ?? 0) + 1
      const today = dailySummary(school)
      return HttpResponse.json({
        schoolId: REVIEW_IDS.schoolId,
        academicYearId: REVIEW_IDS.academicYearId,
        date: REVIEW_TODAY,
        enrollment: { totalEnrolled: students.length, byGradeLevel: byGrade, byStatus: { active: students.filter((s) => s.state !== 'left').length, withdrawn: students.filter((s) => s.state === 'left').length }, recentEnrollments: 0, recentWithdrawals: students.filter((s) => s.state === 'left').length },
        activeSectionsCount: school.sections.length,
        attendance: school.sections.length ? { ...today, totalRecorded: today.totalRecorded ?? 0, remote: 0, attendanceRate: today.attendanceRate } : null,
        _cached: false,
      })
    }),
    http.get(`${A}/schools/:schoolId/years/:yearId/enrollments/summary`, () => {
      const byGrade: Record<string, number> = {}
      for (const s of students) byGrade[s.gradeKey] = (byGrade[s.gradeKey] ?? 0) + 1
      return HttpResponse.json({ totalEnrolled: students.length, byGradeLevel: byGrade, byStatus: { active: students.length } })
    }),
    http.get(`${A}/schools/:schoolId/years/:yearId/enrollments`, ({ request }) => HttpResponse.json(page(students.map((s) => enrollmentDto(s)), new URL(request.url), 200))),

    http.get(`${A}/courses`, ({ request }) => HttpResponse.json(page(school.courses.map(courseDto), new URL(request.url), 200))),
    http.get(`${A}/course-offerings`, () => HttpResponse.json({ items: [], hasMore: false })),
    http.get(`${A}/grade-level-rules`, () => HttpResponse.json({ items: [] })),

    http.get(`${A}/exams/exam-pattern`, () => HttpResponse.json({ archetype: 'PABSON', examPattern: ['unit_test', 'terminal', 'pre_board', 'final'] })),
    http.get(`${A}/exams/:examId/courses`, ({ params }) => {
      const rows = papersOf(String(params.examId)).map((p) => examCourseDto(p, school))
      return HttpResponse.json({ items: school.papers.length ? rows : [], hasMore: false })
    }),
    http.get(`${A}/exams/:examId/scores`, ({ params, request }) => {
      const paper = papersOf(String(params.examId)).find((p) => p.id === new URL(request.url).searchParams.get('examCourseId'))
      if (!paper || o.scores === 'none') return HttpResponse.json({ items: [], hasMore: false })
      const items = school.sections
        .filter((s) => s.grade.key === paper.gradeKey)
        .flatMap((s) => {
          const partial = o.scores === 'partial' && paper.gradeKey === '8' && paper.subject === 'Science'
          return examScoreDtos(school, paper, s, partial ? 12 : s.students, o.scores === 'absent' ? 2 : 0)
        })
      return HttpResponse.json({ items, hasMore: false })
    }),
    http.post(`${A}/exams`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      return HttpResponse.json({ ...examDto(REVIEW_EXAMS[5]), ...body, examId: REVIEW_EXAMS[5].id, status: 'draft' }, { status: 201 })
    }),
    http.get(`${A}/exams/:examId`, ({ params, request }) => {
      const e = school.exams.find((x) => x.id === params.examId)
      return e ? HttpResponse.json(examDto(e)) : notFound(new URL(request.url).pathname)
    }),
    http.get(`${A}/exams`, ({ request }) => {
      const url = new URL(request.url)
      const status = url.searchParams.get('status')
      const rows = school.exams.map((e) => examDto(e)).filter((e) => !status || e.status === status)
      return HttpResponse.json(page(rows, url, 100))
    }),

    http.get(`${A}/result-cards`, ({ request }) => {
      const url = new URL(request.url)
      const enrollmentId = url.searchParams.get('enrollmentId')
      const own = enrollmentId ? students.find((s) => reviewUuid(80, s.index + 1) === enrollmentId) : undefined
      return HttpResponse.json(page(o.cards ? resultCardDtos(school, o.cards) : own && url.searchParams.get('status') !== 'draft' ? recordCards(school, own) : [], url, 200))
    }),
    http.get(`${A}/classwork`, () =>
      HttpResponse.json(
        o.classwork
          ? {
              sectionId: school.sections[14]?.sectionId ?? REVIEW_IDS.schoolId,
              topics: [{ topicId: '00000096-0000-4000-8000-000000000001', sectionId: school.sections[14]?.sectionId, schoolId: REVIEW_IDS.schoolId, name: 'Light and shadows', sortOrder: 1, createdAt: '2026-12-01T04:00:00.000Z', updatedAt: '2026-12-01T04:00:00.000Z' }],
              items: [
                { itemId: '00000097-0000-4000-8000-000000000001', sectionId: school.sections[14]?.sectionId, schoolId: REVIEW_IDS.schoolId, type: 'assignment', title: 'Science worksheet: light and shadows', topicId: '00000096-0000-4000-8000-000000000001', topicName: 'Light and shadows', sortOrder: 1, possiblePoints: 10, dueDate: '2026-12-17', status: 'published', publishedAt: '2026-12-14T04:00:00.000Z', createdAt: '2026-12-14T04:00:00.000Z', updatedAt: '2026-12-14T04:00:00.000Z', createdBy: 'staff' },
                { itemId: '00000097-0000-4000-8000-000000000002', sectionId: school.sections[14]?.sectionId, schoolId: REVIEW_IDS.schoolId, type: 'assignment', title: 'Draw the water cycle', description: 'Draw the water cycle and name its four stages: evaporation, condensation, precipitation and collection. Use the worksheet if it helps.', sortOrder: 2, dueDate: '2026-12-18', status: 'published', publishedAt: '2026-12-16T04:46:00.000Z', attachments: [{ attachmentId: '00000098-0000-4000-8000-000000000001', kind: 'file', fileName: 'Water cycle worksheet.pdf', fileType: 'application/pdf', fileSize: 86016 }], createdAt: '2026-12-16T04:46:00.000Z', updatedAt: '2026-12-16T04:46:00.000Z', createdBy: 'staff' },
              ],
            }
          : { sectionId: school.sections[14]?.sectionId ?? REVIEW_IDS.schoolId, topics: [], items: [] },
      ),
    ),
  ]
}

/** The classroom stream's own reads: the bell, the timetabled subject Sections, and the register over a range of days. */
function streamHandlers(school: ReviewSchool, recorded: boolean): HttpHandler[] {
  const rows = [...school.sections.map(sectionDto), ...school.sections.flatMap((s) => {
    const timed = timetabledSections(school, s)
    return timed.length ? timed : subjectSectionDtos(school).filter((x) => x.gradeLevel === s.grade.key && x.sectionNumber === s.section)
  })]
  return [
    http.get('/api/schools/:schoolId/class-periods', () => HttpResponse.json(reviewBell())),
    http.get(`${A}/sections`, ({ request }) => HttpResponse.json(page(rows, new URL(request.url), 200))),
    http.get(`${A}/section-attendance`, ({ request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('from')
      const to = url.searchParams.get('to')
      const s = school.sections.find((x) => x.sectionId === url.searchParams.get('sectionId'))
      if (!from || !to) return undefined
      if (!s || !recorded) return HttpResponse.json({ sectionId: url.searchParams.get('sectionId'), schoolId: REVIEW_IDS.schoolId, from, to, dates: [] })
      return HttpResponse.json(sectionAttendanceRange(school, s, from, to))
    }),
    http.get(`${A}/exams`, ({ request }) => {
      const url = new URL(request.url)
      const status = url.searchParams.get('status')
      const rows = school.exams.map((e) => ({ ...examDto(e), ...(e.id === SECOND_TERMINAL.id && { updatedAt: '2026-12-15T05:17:00.000Z' }) })).filter((e) => !status || e.status === status)
      return HttpResponse.json(page(rows, url, 100))
    }),
  ]
}

// ---------------------------------------------------------------------------
// Import and admit: the writes these two screens make.

type ImportMode = 'check' | 'running' | 'stopped' | 'done' | 'partial' | 'undone'
type ImportReason = { code: string; message: string; otherRow?: number }
type ImportStudent = { firstName?: string; lastName?: string; birthDate?: string; gender?: string; gradeLevel?: string; section?: string }

const IMPORT_JOB_ID = '00000098-0000-4000-8000-000000000001'
const GENDERS = ['m', 'f', 'male', 'female', 'other', 'prefer_not_to_say']

/** The server's dry run, as generic-import.ts classifies: required fields, the school's grades and sections, the same child twice. */
function classifyImport(school: ReviewSchool, students: readonly ImportStudent[]) {
  const grades = new Set(school.grades.map((g) => g.key))
  const sections = new Set(school.sections.map((s) => `${s.grade.key}|${s.section}`))
  const seen = new Map<string, number>()
  const rows = students.map((st, i) => {
    const row = i + 1
    const reasons: ImportReason[] = []
    if (!st.firstName?.trim()) reasons.push({ code: 'first_name_required', message: 'First name is required.' })
    if (!st.lastName?.trim()) reasons.push({ code: 'last_name_required', message: 'Last name is required.' })
    if (!/^\d{4}-\d{2}-\d{2}$/.test(st.birthDate ?? '')) reasons.push({ code: 'birth_date_invalid', message: 'Birth date must be YYYY-MM-DD.' })
    if (!GENDERS.includes((st.gender ?? '').toLowerCase())) reasons.push({ code: 'gender_unknown', message: `Gender "${st.gender ?? ''}" is not recognised.` })
    if (!st.gradeLevel || !grades.has(st.gradeLevel)) reasons.push({ code: 'grade_required', message: 'Grade level is required and must be one of the school\'s grades.' })
    else if (st.section && !sections.has(`${st.gradeLevel}|${st.section}`)) reasons.push({ code: 'section_not_found', message: `There is no section ${st.section} in ${st.gradeLevel} this year.` })
    if (reasons.length) return { row, outcome: 'fix' as const, reasons }
    const key = `${st.firstName}|${st.lastName}|${st.birthDate}`.toLowerCase()
    const first = seen.get(key)
    seen.set(key, first ?? row)
    return { row, outcome: 'new' as const, reasons: first ? [{ code: 'repeated_in_file', message: `Same name and birth date as row ${first}.`, otherRow: first }] : [] }
  })
  const counts = { new: 0, update: 0, fix: 0, skip: 0 }
  for (const r of rows) counts[r.outcome]++
  return { dryRun: true, imported: 0, enrolled: 0, skipped: 0, errors: [], rows, counts }
}

function importJob(status: 'queued' | 'running' | 'succeeded' | 'failed', outcomes: ReturnType<typeof classifyImport>['rows'], total: number, error?: string) {
  const created = outcomes.filter((r) => r.outcome === 'new').length
  return {
    jobId: IMPORT_JOB_ID,
    schoolId: REVIEW_IDS.schoolId,
    status,
    totalRows: total,
    enrollInAcademicYearId: REVIEW_IDS.academicYearId,
    studentsCreated: created,
    studentsEnrolled: created,
    failed: outcomes.filter((r) => r.outcome === 'fix').length,
    skipped: outcomes.filter((r) => r.outcome === 'skip').length,
    createdAt: '2026-12-16T04:30:00.000Z',
    ...(status === 'succeeded' || status === 'failed' ? { completedAt: '2026-12-16T04:33:00.000Z' } : {}),
    ...(error && { error }),
    rowOutcomes: outcomes,
  }
}

const IMPORT_MAPPING = {
  source: 'saved',
  label: 'students-2083.xlsx',
  columns: { fullName: 'Student Name', dateOfBirth: 'DOB', gender: 'Gender', gradeLevel: 'Class', guardianPhone: 'Parent Mobile' },
  updatedBy: 'admin',
  updatedAt: '2026-12-16T04:00:00.000Z',
}

/**
 * The import's endpoints over the review school: the dry run classifies what
 * is sent; the job ends the way the state names (running half way, stopped
 * part way, done, two rows not saved); undo keeps the first two students
 * because they already have attendance.
 */
function importHandlers(mode: ImportMode, opts: { mappings?: boolean; checkDelay?: boolean } = {}): HttpHandler[] {
  let sent: ImportStudent[] = []
  const outcomesNow = () => {
    const all = classifyImport(REVIEW_SCHOOL, sent).rows
    if (mode === 'running') return all.slice(0, Math.floor(all.length / 2))
    if (mode === 'stopped') return all.slice(0, Math.max(1, Math.floor(all.length * 0.6)))
    if (mode === 'partial') {
      const added = all.filter((r) => r.outcome === 'new').slice(-2).map((r) => r.row)
      return all.map((r) => (added.includes(r.row) ? { row: r.row, outcome: 'fix' as const, reasons: [{ code: 'create_failed', message: 'The student could not be saved.' }] } : r))
    }
    return all
  }
  const currentJob = () => {
    if (!sent.length) return importJob(mode === 'running' ? 'running' : 'queued', [], 412)
    const outcomes = outcomesNow()
    if (mode === 'running') return importJob('running', outcomes, sent.length)
    if (mode === 'stopped') return importJob('failed', outcomes, sent.length, 'The connection to the database dropped.')
    return importJob('succeeded', outcomes, sent.length)
  }
  return [
    http.get(`${A}/schools/:schoolId/import-mappings`, () => HttpResponse.json({ items: opts.mappings ? [IMPORT_MAPPING] : [] })),
    http.put(`${A}/schools/:schoolId/import-mappings/:source`, async ({ request, params }) => HttpResponse.json({ ...((await request.json()) as object), source: params.source, updatedBy: 'admin', updatedAt: '2026-12-16T04:00:00.000Z' })),
    http.get(`${A}/students/import/jobs`, () => HttpResponse.json({ items: mode === 'running' ? [currentJob()] : [] })),
    http.get(`${A}/students/import/jobs/:jobId`, () => HttpResponse.json(currentJob())),
    http.post(`${A}/students/import`, async ({ request }) => {
      const body = (await request.json()) as { dryRun?: boolean; background?: boolean; students: ImportStudent[] }
      if (body.background) {
        sent = body.students
        return HttpResponse.json({ jobId: IMPORT_JOB_ID, status: 'queued', totalRows: sent.length, schoolId: REVIEW_IDS.schoolId, enrollInAcademicYearId: REVIEW_IDS.academicYearId }, { status: 202 })
      }
      if (opts.checkDelay) await delay('infinite')
      return HttpResponse.json(classifyImport(REVIEW_SCHOOL, body.students))
    }),
    http.post(`${A}/students/import/jobs/:jobId/undo`, () => {
      const added = outcomesNow().filter((r) => r.outcome === 'new')
      const rows = added.map((r, i) =>
        i < 2
          ? { row: r.row, studentId: `00000099-0000-4000-8000-${String(r.row).padStart(12, '0')}`, outcome: 'keep' as const, reasons: [{ code: 'has_attendance', message: 'Has attendance this year.' }] }
          : { row: r.row, studentId: `00000099-0000-4000-8000-${String(r.row).padStart(12, '0')}`, outcome: 'remove' as const, reasons: [] },
      )
      const kept = rows.filter((r) => r.outcome === 'keep').length
      return HttpResponse.json({ jobId: IMPORT_JOB_ID, dryRun: false, removed: rows.length - kept, rows, counts: { remove: rows.length - kept, keep: kept, skip: 0 }, outcomesTruncated: false })
    }),
    ...readHandlers(REVIEW_SCHOOL),
  ]
}

function admitWrites(mode: 'ok' | 'invalid' | 'error' | 'saving'): HttpHandler[] {
  const s = REVIEW_SCHOOL.students[0]
  return [
    http.post(`${A}/students`, async ({ request }) => {
      if (mode === 'saving') await delay('infinite')
      if (mode === 'invalid') return failure(422, 'Unprocessable Entity', 'VALIDATION_FAILED', 'Check the date of birth: it is after today.', new URL(request.url).pathname)
      if (mode === 'error') return serverError(new URL(request.url).pathname)
      return HttpResponse.json(studentDto(s), { status: 201 })
    }),
    http.post(`${A}/schools/:schoolId/years/:yearId/admissions`, async ({ request }) => {
      if (mode === 'saving') await delay('infinite')
      if (mode === 'invalid') return failure(422, 'Unprocessable Entity', 'VALIDATION_FAILED', 'Choose a class with an open seat.', new URL(request.url).pathname)
      if (mode === 'error') return serverError(new URL(request.url).pathname)
      return HttpResponse.json({ student: studentDto(s), enrollment: enrollmentDto(s) }, { status: 201 })
    }),
  ]
}

// ---------------------------------------------------------------------------
// Failure states: the same screen reads, answered the way the state needs.

const academicsPaths = [`${A}/*`, '/api/schools/:schoolId/locations', '/api/schools/:schoolId/class-periods', '/api/schools/:schoolId/academic-years/:yearId/grading-periods']

function failing(school: ReviewSchool, how: 'loading' | 'error' | 'offline' | 'no-access'): HttpHandler[] {
  const answer = async ({ request }: { request: Request }) => {
    const path = new URL(request.url).pathname
    if (how === 'loading') return delay('infinite')
    if (how === 'offline') return HttpResponse.error()
    return how === 'error' ? serverError(path) : forbidden(path)
  }
  return [...contextHandlers(school).slice(0, 1), ...academicsPaths.map((p) => http.all(p, answer))]
}

// ---------------------------------------------------------------------------
// Screens, states, and what each one serves.

const GENERIC = ['default', 'empty', 'loading', 'error', 'offline', 'big', 'no-access'] as const
type Generic = (typeof GENERIC)[number]

const NO_LIBRARY = 'There is no library backend: LibraryItem and LibraryLoan do not exist yet (AC-17 is parked).'
const NO_WORKFLOW = 'MarkEntryWorkflow (Marking, Sent for checking, Checked, Locked) is not in the backend yet, so there is nothing to check or lock.'
const NO_BEDROCK = 'Reading a photographed mark slip is MarkSlipImport on Bedrock, which V1 hides (errata E-6).'
const NO_PROVENANCE = 'Who entered a mark and when (MarkProvenance, MarkChangeRequest) is not in the backend yet.'

interface ScreenSpec {
  states: readonly string[]
  /** Pending states and why; every other state has handlers. */
  pending?: Readonly<Record<string, string>>
  /** The usual reads this screen starts from. */
  reads?: ReadOptions
  /** Handlers for states beyond the generic seven (prepended to the reads). */
  custom?: Readonly<Record<string, () => HttpHandler[]>>
  /** Parts of the approved screen the handlers cannot serve yet. */
  note?: string
}

export const SCREENS: Readonly<Record<string, ScreenSpec>> = {
  'academics-overview-overview': {
    states: GENERIC,
    note: 'The road to the exam reads the exam list, the school calendar and the day\'s attendance overview. Papers without a setter (EX-6), unprinted admit cards (EX-8), a marks deadline, the marking window and enrollment applications have no read yet, so those are not served.',
  },
  'academics-students-list': { states: GENERIC },
  'academics-students-record': {
    states: ['default', 'empty', 'loading', 'error', 'offline', 'needs-review'],
    custom: { 'needs-review': () => readHandlers(REVIEW_SCHOOL, { recordStudent: 'review' }) },
    note: 'The ID card, transport, the audit trail, homework due and messaging the family are extensions the API does not serve. Empty is the student no longer at the school (a 404); needs-review is a student with no class yet.',
  },
  'academics-students-admit': {
    states: ['start', 'family', 'default', 'invalid', 'error', 'saving', 'done', 'loading', 'no-access'],
    pending: { family: 'Finding a family and linking a sibling reads the family search (FamilySearchPage) and FamilyAccount extension, which are not modelled in the fixtures yet.' },
    custom: {
      start: () => [...admitWrites('ok'), ...readHandlers(REVIEW_SCHOOL)],
      default: () => [...admitWrites('ok'), ...readHandlers(REVIEW_SCHOOL)],
      invalid: () => [...admitWrites('invalid'), ...readHandlers(REVIEW_SCHOOL)],
      error: () => [...admitWrites('error'), ...readHandlers(REVIEW_SCHOOL)],
      saving: () => [...admitWrites('saving'), ...readHandlers(REVIEW_SCHOOL)],
      done: () => [...admitWrites('ok'), ...readHandlers(REVIEW_SCHOOL)],
    },
    note: 'The printed ID card, the first invoice and the papers owed are extensions the admission does not return.',
  },
  'academics-students-import': {
    states: ['upload', 'sheet', 'waiting', 'matched', 'default', 'clear', 'plan', 'wrong', 'expired', 'big', 'running', 'stopped', 'done', 'partial', 'undone', 'loading', 'error', 'no-access'],
    pending: {
      plan: 'The plan\'s student limit ("room for 120 more") is a billing-plan check with no endpoint yet.',
      expired: 'A stored check from 32 days ago needs saved dry-run answers; the import has none.',
    },
    custom: {
      upload: () => importHandlers('check'),
      sheet: () => importHandlers('check'),
      waiting: () => importHandlers('check', { checkDelay: true }),
      matched: () => importHandlers('check', { mappings: true }),
      default: () => importHandlers('check', { mappings: true }),
      clear: () => importHandlers('check', { mappings: true }),
      wrong: () => importHandlers('check'),
      big: () => importHandlers('check'),
      running: () => importHandlers('running', { mappings: true }),
      stopped: () => importHandlers('stopped', { mappings: true }),
      done: () => importHandlers('done', { mappings: true }),
      partial: () => importHandlers('partial', { mappings: true }),
      undone: () => importHandlers('undone', { mappings: true }),
    },
    note: 'The dry run classifies the rows sent the way the server does; what the screen shows in each state depends on the file brought (sheet: several tabs; wrong: a staff list, read on the device; big: over 1,000 rows, refused on the device). The undo route is in @aibrains/shared-types 0.126 but not in the deployed contract. Add class 7 C, Import staff instead, an undo deadline and the kept original file are not served.',
  },
  'academics-classes-list': { states: GENERIC },
  'academics-classes-classroom-stream': {
    states: ['default', 'empty', 'loading', 'error', 'offline', 'no-access'],
    custom: { default: () => [...streamHandlers(REVIEW_SCHOOL, true), ...readHandlers(REVIEW_SCHOOL, { classwork: true, allSections: true })], empty: () => [...streamHandlers(REVIEW_SCHOOL, false), ...readHandlers(REVIEW_SCHOOL, { allSections: true })] },
    note: 'Grade 7 B over the day shift\'s bell, its subject Sections\' meetings, its register by day (section-attendance from/to) and its classwork; empty is the same class with nothing recorded. Notices, receipts, comments, marks posted, meeting slots, cover teachers and per-student flags have no endpoint yet (G-14 to G-19).',
  },
  'academics-classes-rollcall': {
    states: ['default', 'saved', 'empty', 'offline', 'loading', 'error', 'no-access'],
    custom: { saved: () => readHandlers(REVIEW_SCHOOL, { attendanceSaved: true }) },
    note: 'default is 7 B, which has not marked; saved reads every class as marked.',
  },
  'academics-classes-marks': {
    states: ['default', 'check', 'absent', 'history', 'offline', 'conflict', 'done', 'submitted', 'locked', 'reexam', 'unit', 'empty', 'loading', 'error', 'no-access', 'bring'],
    pending: {
      check: NO_WORKFLOW,
      history: NO_PROVENANCE,
      done: NO_WORKFLOW,
      submitted: NO_WORKFLOW,
      locked: NO_WORKFLOW,
      reexam: 'A re-exam sitting is not modelled by the exam endpoints yet.',
      bring: NO_BEDROCK,
    },
    reads: { scores: 'partial' },
    custom: {
      absent: () => readHandlers(REVIEW_SCHOOL, { scores: 'absent' }),
      unit: () => readHandlers(REVIEW_SCHOOL, { scores: 'full' }),
      empty: () => readHandlers(REVIEW_SCHOOL, { scores: 'none' }),
      conflict: () => [
        http.all(`${A}/exams/:examId/scores/*`, ({ request }) => failure(409, 'Conflict', 'EXAM_SCORE_VERSION_CONFLICT', 'Someone else changed this mark. Reload to see it.', new URL(request.url).pathname)),
        ...readHandlers(REVIEW_SCHOOL, { scores: 'partial' }),
      ],
    },
    note: 'default is Unit test 2, Science, Grade 8: 12 of 36 marks in.',
  },
  'academics-classes-marks-bring': {
    states: ['default', 'bring', 'reading', 'blurry', 'done', 'offline', 'loading', 'error', 'no-access'],
    pending: Object.fromEntries(['default', 'bring', 'reading', 'blurry', 'done', 'offline', 'loading', 'error', 'no-access'].map((s) => [s, NO_BEDROCK])),
  },
  'academics-exams-list': { states: GENERIC },
  'academics-exams-exam': {
    states: ['default', 'empty', 'loading', 'error', 'offline'],
    custom: { empty: () => readHandlers({ ...REVIEW_SCHOOL, papers: [] }) },
    note: 'Papers are served without setters or halls (PaperSetter and per-paper hall have no endpoint). empty opens an exam with no papers.',
  },
  'academics-exams-new': {
    states: ['default', 'loading', 'error', 'no-access'],
  },
  'academics-exams-check-marks': {
    states: ['default', 'paper', 'request', 'sendback', 'empty', 'offline', 'loading', 'error', 'no-access'],
    pending: Object.fromEntries(['default', 'paper', 'request', 'sendback', 'empty', 'offline', 'loading', 'error', 'no-access'].map((s) => [s, NO_WORKFLOW])),
  },
  'academics-exams-results': {
    states: ['default', 'confirm', 'published', 'empty', 'loading', 'error', 'no-access'],
    reads: { cards: 'draft' },
    custom: {
      published: () => [
        http.get(`${A}/exams/${REVIEW_EXAMS[1].id}`, () => HttpResponse.json({ ...examDto(REVIEW_EXAMS[1]), status: 'published', publishedAt: '2026-12-16T12:15:00.000Z' })),
        ...readHandlers(REVIEW_SCHOOL, { cards: 'published' }),
      ],
      empty: () => readHandlers(REVIEW_SCHOOL, { cards: undefined }),
    },
    note: 'Unit test 2, Grade 8: 36 cards, Mathematics missing for the seventh student. The 6:00 PM family notice is not served.',
  },
  'academics-curriculum-courses': {
    states: ['default', 'empty', 'loading', 'error', 'offline'],
    reads: { allSections: true },
    note: 'The CDC 2083 framework line and Copy from last year are not served: courses carry curriculumRef (CDC_NCF_2076) and there is no course copy endpoint.',
  },
  'academics-library-desk': {
    states: ['default', 'empty', 'loading', 'error', 'no-access'],
    pending: Object.fromEntries(['default', 'empty', 'loading', 'error', 'no-access'].map((s) => [s, NO_LIBRARY])),
  },
}

function build(screen: string, state: string): HttpHandler[] {
  const spec = SCREENS[screen]
  const reads = spec.reads ?? {}
  const custom = spec.custom?.[state]
  if (custom) return custom()
  switch (state as Generic) {
    case 'empty':
      return readHandlers(EMPTY_SCHOOL, reads)
    case 'big':
      return readHandlers(REVIEW_SCHOOL_BIG, reads)
    case 'loading':
    case 'error':
    case 'offline':
    case 'no-access':
      return failing(REVIEW_SCHOOL, state as 'loading')
    default:
      return readHandlers(REVIEW_SCHOOL, reads)
  }
}

export interface PendingScenario {
  name: ScenarioName
  reason: string
}

const entries = Object.entries(SCREENS).flatMap(([screen, spec]) => spec.states.map((state) => ({ screen, state, name: `${screen}:${state}`, reason: spec.pending?.[state] })))

/** Scenarios whose backend does not exist yet: named, not faked. */
export const pending: readonly PendingScenario[] = entries.filter((e) => e.reason).map((e) => ({ name: e.name, reason: e.reason as string }))

/** Every scenario that has handlers. */
export const scenarioNames: readonly ScenarioName[] = entries.filter((e) => !e.reason).map((e) => e.name)

/** The handlers for one scenario; throws for an unknown or pending name. */
export function academicsScenario(name: ScenarioName): HttpHandler[] {
  const e = entries.find((x) => x.name === name)
  if (!e) throw new Error(`Unknown Academics scenario "${name}"`)
  if (e.reason) throw new Error(`Academics scenario "${name}" is pending: ${e.reason}`)
  return build(e.screen, e.state)
}

/** Install a scenario on an MSW node server; `server.resetHandlers()` (the suite does it after each test) removes it. */
export function useAcademicsScenario(server: Pick<SetupServer, 'use'>, name: ScenarioName): void {
  server.use(...academicsScenario(name))
}

/** What the approved screen shows that a scenario cannot serve yet, by screen id. */
export const scenarioNotes: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(SCREENS).filter(([, s]) => s.note).map(([id, s]) => [id, s.note as string]))
