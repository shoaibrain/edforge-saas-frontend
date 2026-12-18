/**
 * The review school (review-school.ts) in the response shapes the Academics
 * app reads: the @aibrains/shared-types DTOs, so tsc checks every row, and the
 * schemas the tests parse them with. Test only.
 *
 * A class is its register Section: gradeLevel is the school's local grade code,
 * sectionName and sectionNumber the section letter, the room and building come
 * from the section's location. Subject Sections (one per course, sharing the
 * roster) carry `keepsDailyRegister: false`.
 */

import type {
  AcademicSessionResponseDto,
  AttendanceBacklogResponseDto,
  AttendanceOverviewResponseDto,
  ClassPeriodListResponseDto,
  CourseOfferingResponseDto,
  CourseResponseDto,
  DailyAttendanceSummaryDto,
  EnrollmentResponseDto,
  ExamCourseResponseDto,
  ExamResponseDto,
  ExamScoreResponseDto,
  ResultCardResponseDto,
  LocationResponseDto,
  SectionAttendanceListResponseDto,
  SectionResponseDto,
  SectionRosterResponseDto,
  SectionsSummaryResponseDto,
  StudentListResponseDto,
  StudentResponseDto,
  SchoolCalendarResponseDto,
  SectionAttendanceRangeResponseDto,
} from '@aibrains/shared-types'
import {
  EXAM_DAYS,
  REVIEW_HOLIDAYS,
  REVIEW_IDS,
  SECOND_TERMINAL,
  REVIEW_NOW,
  REVIEW_TODAY,
  UNIT_TEST_2_PAPERS,
  UNIT_TEST_SUBJECTS,
  unitTestMark,
  absentToday,
  className,
  reviewUuid,
  studentsOf,
  type ReviewCourse,
  type ReviewExam,
  type ReviewPaper,
  type ReviewSchool,
  type ReviewSection,
  type ReviewStudent,
} from './review-school'

const { schoolId, tenantId, academicYearId, termId } = REVIEW_IDS
const STAMP = '2026-04-14T04:00:00.000Z'

export type StudentListItem = StudentListResponseDto['items'][number]

const STATUS: Record<ReviewStudent['state'], StudentResponseDto['status']> = { active: 'active', review: 'active', left: 'withdrawn' }

export function studentDto(s: ReviewStudent): StudentResponseDto {
  const [first, ...rest] = s.guardian.name.split(' ')
  return {
    studentId: s.id,
    schoolId,
    tenantId,
    firstName: s.firstName,
    lastName: s.lastName,
    fullName: s.fullName,
    dateOfBirth: s.dateOfBirth,
    gender: s.gender,
    studentNumber: s.studentNumber,
    currentGradeLevel: s.gradeKey,
    status: STATUS[s.state],
    enrollmentDate: '2026-04-14',
    guardians: [
      {
        guardianId: reviewUuid(70, s.index + 1),
        relationship: s.guardian.relationship,
        firstName: first,
        lastName: rest.join(' '),
        phone: s.guardian.phone,
        phoneType: 'mobile',
        isPrimary: true,
        hasPortalAccess: false,
        canPickup: true,
      },
    ],
    ...(s.parents && { fatherName: s.parents.father, motherName: s.parents.mother }),
    notes: s.state === 'review' ? 'Needs review: date of birth is missing, the date shown is an estimate from the grade.' : undefined,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

/** Days the second term has recorded so far: 74% present is 6.5 days missed, 83% is 4.25, so "Absent 5+ days" is exactly the low rows. */
const TERM_DAYS = 25

export function studentListItem(school: ReviewSchool, s: ReviewStudent): StudentListItem {
  const sec = school.sections.find((x) => x.sectionId === s.sectionId) as ReviewSection
  const { guardians, ...base } = studentDto(s)
  return {
    ...base,
    guardians: guardians?.map((g) => ({ ...g, hasPhone: s.state !== 'review', phone: undefined, email: undefined })),
    sections: [{ sectionId: sec.sectionId, sectionName: sec.section, sectionNumber: sec.section }],
    attendanceRate: { studentId: s.id, presentDays: Math.round(s.attendancePct * 2.5) / 10, recordedDays: TERM_DAYS, rate: s.attendancePct, markedRate: s.attendancePct },
  } as StudentListItem
}

export function sectionDto(s: ReviewSection): SectionResponseDto {
  return {
    sectionId: s.sectionId,
    tenantId,
    schoolId,
    academicYearId,
    termId,
    sectionNumber: s.section,
    sectionName: s.section,
    gradeLevel: s.grade.key,
    primaryTeacherId: s.teacher?.id,
    primaryTeacherName: s.teacher?.en,
    coTeacherIds: [],
    locationId: reviewUuid(90, s.index + 1),
    locationRoomNumber: s.room.en,
    meetings: [],
    staff: s.teacher ? [{ staffId: s.teacher.id, classroomPosition: 'TeacherOfRecord', beginDate: '2026-04-14' }] : [],
    keepsDailyRegister: true,
    maxEnrollment: s.capacity,
    currentEnrollment: s.students,
    isActive: true,
    status: 'open',
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

/** The class's room as a Location, with its building. */
export function locationDto(s: ReviewSection): LocationResponseDto {
  return {
    locationId: reviewUuid(90, s.index + 1),
    schoolId,
    tenantId: reviewUuid(1, 1),
    roomNumber: s.room.en,
    buildingName: s.building,
    capacity: s.capacity,
    locationType: s.room.en === 'Science lab' ? 'lab' : 'classroom',
    isActive: true,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

/** One Section per course of the class's grade, sharing its register's roster; its teacher is the course's. */
export function subjectSectionDtos(school: ReviewSchool): SectionResponseDto[] {
  return school.sections.flatMap((s) =>
    school.courses
      .filter((c) => c.gradeKey === s.grade.key)
      .map((c): SectionResponseDto => ({
        ...sectionDto(s),
        sectionId: reviewUuid(21, s.index * 10 + school.courses.indexOf(c) + 1),
        courseId: c.id,
        courseCode: c.code,
        courseName: c.en,
        primaryTeacherId: c.teacher?.id,
        primaryTeacherName: c.teacher?.en,
        staff: c.teacher ? [{ staffId: c.teacher.id, classroomPosition: 'TeacherOfRecord', beginDate: '2026-04-14' }] : [],
        keepsDailyRegister: false,
        maxEnrollment: s.capacity,
        currentEnrollment: s.students,
      })),
  )
}

export function enrollmentDto(s: ReviewStudent): EnrollmentResponseDto {
  const left = s.state === 'left'
  return {
    enrollmentId: reviewUuid(80, s.index + 1),
    studentId: s.id,
    studentName: s.fullName,
    schoolId,
    schoolName: REVIEW_IDS.schoolName,
    tenantId,
    academicYearId,
    academicYearName: REVIEW_IDS.academicYearName,
    gradeLevel: s.gradeKey,
    enrollmentType: 'returning',
    status: left ? 'withdrawn' : 'active',
    entryDate: '2026-04-14',
    exitWithdrawDate: left ? '2026-11-20' : undefined,
    enrollmentDate: '2026-04-14',
    withdrawalDate: left ? '2026-11-20' : undefined,
    sectionId: s.sectionId,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

export function courseDto(c: ReviewCourse): CourseResponseDto {
  const area = { English: 'english_language_arts', Nepali: 'world_languages', Mathematics: 'mathematics', Science: 'science', Social: 'social_studies', Computer: 'technology' } as const
  const subject = { English: 'english', Nepali: 'nepali', Mathematics: 'mathematics', Science: 'science', Social: 'social_studies', Computer: 'computer_science' } as const
  return {
    courseId: c.id,
    schoolId,
    tenantId,
    courseCode: c.code,
    courseName: c.en,
    gradeLevels: [c.gradeKey],
    credits: 1,
    subjectArea: area[c.subject],
    courseType: 'required',
    requirement: 'compulsory',
    academicSubject: subject[c.subject],
    typicalDuration: 'year',
    periodsPerWeek: c.periodsPerWeek,
    isActive: true,
    archived: false,
    academicYearId,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

export function examDto(e: ReviewExam): ExamResponseDto {
  return {
    examId: e.id,
    schoolId,
    tenantId,
    examName: e.en,
    academicYearId,
    termId,
    examType: e.examType,
    startDate: e.startDate ?? '2027-03-15',
    endDate: e.endDate ?? '2027-03-22',
    status: e.status,
    gradeLevels: e.gradeKeys,
    description: e.note,
    papersTotal: e.papers,
    papersMarked: e.stage >= 2 ? e.papersMarked : undefined,
    marksLeft: e.stage === 2 ? e.papers - e.papersMarked : undefined,
    resultGenerationStatus: e.stage >= 3 ? 'generated' : undefined,
    publishedAt: e.stage === 4 ? '2026-10-29T04:00:00.000Z' : undefined,
    version: 1,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

export function examCourseDto(p: ReviewPaper, school: ReviewSchool): ExamCourseResponseDto {
  const c = school.courses.find((x) => x.id === p.courseId) as ReviewCourse
  return {
    examCourseId: p.id,
    examId: p.examId,
    schoolId,
    tenantId,
    courseId: p.courseId,
    courseName: `${c.en} · ${p.gradeKey}`,
    courseCode: c.code,
    maxMarks: p.maxMarks,
    passingMarks: p.passMarks,
    sittingDate: p.date,
    startTime: p.startTime,
    endTime: p.endTime,
    version: 1,
    createdAt: STAMP,
    updatedAt: STAMP,
  }
}

export function rosterDto(school: ReviewSchool, s: ReviewSection): SectionRosterResponseDto {
  return {
    sectionId: s.sectionId,
    sectionNumber: s.section,
    courseName: className(s),
    students: studentsOf(school, s).map((st) => ({
      studentId: st.id,
      studentName: st.fullName,
      studentNumber: st.studentNumber,
      currentGradeLevel: st.gradeKey,
      sectionId: s.sectionId,
      rollNumber: String(st.roll),
      enrolledAt: STAMP,
    })),
    totalCount: s.students,
  } as SectionRosterResponseDto
}

/** Today's register for a class: nothing for a class that has not marked, an absent row per absent student otherwise. */
export function sectionAttendanceDto(school: ReviewSchool, s: ReviewSection): SectionAttendanceListResponseDto {
  const roster = studentsOf(school, s)
  const away = absentToday(s, roster)
  const items = s.present === null
    ? []
    : roster.map((st) => ({
        sectionAttendanceId: reviewUuid(110, st.index + 1),
        studentId: st.id,
        studentName: st.fullName,
        schoolId,
        sectionId: s.sectionId,
        academicYearId,
        date: REVIEW_TODAY,
        status: away.has(st.id) ? ('absent' as const) : ('present' as const),
        parentNotified: false,
        createdAt: REVIEW_NOW,
        updatedAt: REVIEW_NOW,
      }))
  return { items, hasMore: false } as SectionAttendanceListResponseDto
}

export function dailySummary(school: ReviewSchool): DailyAttendanceSummaryDto {
  const marked = school.sections.filter((s) => s.marked)
  const recorded = marked.reduce((a, s) => a + s.students, 0)
  const present = marked.reduce((a, s) => a + (s.present ?? 0), 0)
  return {
    date: REVIEW_TODAY,
    schoolId,
    totalStudents: school.students.length,
    totalRecorded: recorded,
    present,
    absent: recorded - present,
    late: 0,
    excused: 0,
    halfDay: 0,
    remote: 0,
    attendanceRate: recorded ? Math.round((present / recorded) * 1000) / 10 : null,
    expectedStudents: school.students.length,
    recordedStudents: recorded,
    dayState: recorded ? 'recorded' : 'unmarked',
  }
}

export function attendanceOverview(school: ReviewSchool): AttendanceOverviewResponseDto {
  const today = dailySummary(school)
  return {
    isInstructionalDay: true,
    todaySummary: today,
    sectionCompletion: {
      totalSections: school.sections.length,
      sectionsWithAttendance: school.sections.filter((s) => s.marked).length,
      sections: school.sections.map((s) => ({
        sectionId: s.sectionId,
        sectionNumber: s.section,
        courseName: className(s),
        studentCount: s.students,
        recordedCount: s.marked ? s.students : 0,
        presentCount: s.present ?? undefined,
        isComplete: s.marked,
        takenBy: s.marked ? s.teacher?.en : undefined,
        meetsToday: true,
        keepsDailyRegister: true,
        expected: true,
      })),
    },
    trend: [today],
    periodAverages: { last7Days: 94.8, last30Days: 93.9, academicYear: 93.2 },
    atRiskStudents: school.students
      .filter((s) => s.attendancePct < 80)
      .slice(0, 5)
      .map((s) => ({ studentId: s.id, studentName: s.fullName, gradeLevel: s.gradeKey, attendanceRate: s.attendancePct, totalDays: 60, absentDays: 60 - Math.round(s.attendancePct * 0.6), trend: 'declining' as const })),
    totalAtRiskCount: school.students.filter((s) => s.attendancePct < 80).length,
    absenceBreakdown: { unexcused: 0, excused: 0, late: 0, halfDay: 0, remote: 0 },
    dayOfWeekPattern: {},
  } as AttendanceOverviewResponseDto
}

/** `GET /academics/attendance/school-calendar` for a range: Sunday to Friday open, Saturday and the named holidays closed. */
export function schoolCalendar(from: string, to: string): SchoolCalendarResponseDto {
  const days: SchoolCalendarResponseDto['days'] = []
  for (let d = Date.parse(`${from}T00:00:00Z`); d <= Date.parse(`${to}T00:00:00Z`); d += 86_400_000) {
    const date = new Date(d).toISOString().slice(0, 10)
    const weekday = new Date(d).getUTCDay()
    const name = REVIEW_HOLIDAYS[date]
    days.push({
      date,
      weekday,
      calendarDate: date,
      isInstructionalDay: !name && weekday !== 6,
      ...(name ? { reason: 'holiday' as const, name, source: 'calendar' as const } : weekday === 6 ? { reason: 'weekend' as const, source: 'week' as const } : { source: 'week' as const }),
    })
  }
  return {
    schoolId,
    academicYearId,
    calendarSystem: 'bikram_sambat',
    schoolWeek: [0, 1, 2, 3, 4, 5],
    startDate: from,
    endDate: to,
    instructionalDays: days.filter((d) => d.isInstructionalDay).length,
    months: [],
    days,
  } as SchoolCalendarResponseDto
}

export function backlog(): AttendanceBacklogResponseDto {
  return { schoolId, view: 'backlog', windowDays: 7, from: null, to: null, days: [], missingCount: 0 } as AttendanceBacklogResponseDto
}

export function sectionsSummary(school: ReviewSchool): SectionsSummaryResponseDto {
  return {
    schoolId,
    date: REVIEW_TODAY,
    termId,
    isSchoolDay: true,
    items: school.sections.map((s) => ({
      sectionId: s.sectionId,
      sectionName: s.section,
      sectionNumber: s.section,
      gradeLevel: s.grade.key,
      primaryTeacherId: s.teacher?.id,
      primaryTeacherName: s.teacher?.en,
      studentCount: s.students,
      attendance: {
        recordedCount: s.marked ? s.students : 0,
        byStatus: s.marked ? { present: s.present ?? 0, absent: s.students - (s.present ?? 0) } : {},
        state: s.marked ? ('complete' as const) : ('not_started' as const),
      },
      gradebook: null,
    })),
  } as SectionsSummaryResponseDto
}

export function classPeriods(): ClassPeriodListResponseDto {
  return { items: [], hasMore: false } as ClassPeriodListResponseDto
}

export function movements(school: ReviewSchool) {
  const exits = school.students.filter((s) => s.state === 'left')
  return {
    schoolId,
    from: '2026-04-14',
    to: '2026-12-16',
    items: exits.map((s) => ({ kind: 'exit' as const, date: '2026-11-20', studentId: s.id, studentName: s.fullName, gradeLevel: s.gradeKey, academicYearId, enrollmentId: reviewUuid(80, s.index + 1), exitStatus: 'withdrawn' as const })),
    hasMore: false,
    counts: { entries: 0, exits: exits.length },
  }
}

export function academicYear() {
  return { yearId: academicYearId, schoolId, name: REVIEW_IDS.academicYearName, status: 'active', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13', terms: [] }
}

/** The year's three terms; today falls in the second. */
export function gradingPeriods() {
  const terms = [
    { n: 1, name: 'First term', startDate: '2026-04-14', endDate: '2026-09-15' },
    { n: 2, name: 'Second term', startDate: '2026-09-16', endDate: '2027-01-13' },
    { n: 3, name: 'Third term', startDate: '2027-01-14', endDate: '2027-04-13' },
  ]
  return terms.map((t) => ({
    termId: t.n === 2 ? REVIEW_IDS.termId : `00000003-0000-4000-8000-00000000000${t.n}`,
    yearId: academicYearId,
    schoolId,
    name: t.name,
    periodType: 'term',
    startDate: t.startDate,
    endDate: t.endDate,
    sequence: t.n,
    isCurrent: t.n === 2,
    isActive: true,
  }))
}

/** One academic session per term, tied to its grading period. */
export function academicSessions(): AcademicSessionResponseDto[] {
  return gradingPeriods().map((t, i) => ({
    academicSessionId: reviewUuid(130, i + 1),
    schoolId,
    academicYearId,
    sessionName: t.name,
    beginDate: t.startDate,
    endDate: t.endDate,
    totalInstructionalDays: 100,
    termDescriptor: (['first_quarter', 'second_quarter', 'third_quarter'] as const)[i] ?? 'year_round',
    gradingPeriodIds: [t.termId],
    createdAt: STAMP,
    updatedAt: STAMP,
  }))
}

/** Course offerings: every course in the first term; in the second, the courses sat as terminal papers. */
export function courseOfferings(school: ReviewSchool): CourseOfferingResponseDto[] {
  const [first, second] = academicSessions()
  const terminal = new Set(school.papers.filter((p) => p.examId === SECOND_TERMINAL.id).map((p) => p.courseId))
  const rows = [
    ...school.courses.map((c) => ({ course: c, session: first! })),
    ...school.courses.filter((c) => terminal.has(c.id)).map((c) => ({ course: c, session: second! })),
  ]
  return rows.map(({ course, session }, i) => ({
    courseOfferingId: reviewUuid(140, i + 1),
    tenantId,
    courseId: course.id,
    academicSessionId: session.academicSessionId,
    schoolId,
    courseName: course.en,
    courseCode: course.code,
    sessionName: session.sessionName,
    createdAt: STAMP,
    updatedAt: STAMP,
  }))
}

export function examDayLabel(subject: string): string {
  const d = EXAM_DAYS[subject]
  return `${d.weekday}, ${d.poush} Poush`
}

/** Entered marks for one paper: the first `entered` students of the class, 0 to 10 by the design's mark formula. */
export function examScoreDtos(school: ReviewSchool, paper: ReviewPaper, section: ReviewSection, entered: number, absent = 0): ExamScoreResponseDto[] {
  const subject = Math.max(0, UNIT_TEST_SUBJECTS.indexOf(paper.subject))
  return studentsOf(school, section)
    .slice(0, entered)
    .map((s, i): ExamScoreResponseDto => ({
      examScoreId: reviewUuid(120, s.index * 10 + subject + 1),
      examId: paper.examId,
      examCourseId: paper.id,
      enrollmentId: reviewUuid(80, s.index + 1),
      schoolId,
      tenantId,
      studentId: s.id,
      rawScore: i < absent ? 0 : (unitTestMark(i, subject) ?? 0),
      notTaking: i < absent ? true : undefined,
      status: 'entered',
      enteredBy: section.teacher?.id ?? 'staff',
      enteredAt: REVIEW_NOW,
      version: 1,
      createdAt: REVIEW_NOW,
      updatedAt: REVIEW_NOW,
    }))
}

const LETTER = (m: number) => (m >= 9 ? 'A+' : m >= 8 ? 'A' : m >= 7 ? 'B+' : m >= 6 ? 'B' : m >= 5 ? 'C+' : m >= 4 ? 'C' : m >= 3.5 ? 'D' : 'NG')

/** Unit test 2 result cards for Grade 8: 36 draft cards, Mathematics missing for the seventh student. */
export function resultCardDtos(school: ReviewSchool, status: 'draft' | 'published'): ResultCardResponseDto[] {
  const section = school.sections.find((s) => s.grade.key === '8')
  if (!section) return []
  const papers = UNIT_TEST_2_PAPERS.filter((p) => p.gradeKey === '8' && UNIT_TEST_SUBJECTS.includes(p.subject))
  return studentsOf(school, section).map((s, i): ResultCardResponseDto => {
    const scores = papers
      .map((p, j) => ({ p, m: unitTestMark(i, j) }))
      .filter((x): x is { p: ReviewPaper; m: number } => x.m !== null)
    const total = scores.reduce((a, x) => a + x.m, 0)
    const gpa = scores.length ? Math.round((total / scores.length / 10) * 4 * 100) / 100 : 0
    return {
      cardId: reviewUuid(130, s.index + 1),
      tenantId,
      schoolId,
      enrollmentId: reviewUuid(80, s.index + 1),
      studentId: s.id,
      studentIdentity: { legalName: s.fullName, gradeLevel: s.gradeKey },
      examId: papers[0].examId,
      termId,
      academicYearId,
      courseScores: scores.map(({ p, m }) => ({
        courseId: p.courseId,
        examCourseId: p.id,
        courseName: school.courses.find((c) => c.id === p.courseId)?.en,
        rawScore: m,
        maxMarks: 10,
        grade: LETTER(m),
        gpa: Math.round((m / 10) * 4 * 100) / 100,
        isPassing: m >= 3.5,
      })),
      totalScore: total,
      totalMaxMarks: scores.length * 10,
      termGpa: gpa,
      overallGrade: LETTER(gpa * 2.5),
      status,
      publishedAt: status === 'published' ? '2026-12-16T12:15:00.000Z' : null,
      isTerminalExam: false,
      version: 1,
      createdAt: REVIEW_NOW,
      updatedAt: REVIEW_NOW,
    }
  })
}

// ---------------------------------------------------------------------------
// One class's day and week (the classroom stream): the day shift's bell, its
// subject Sections' meetings, and its register over a range of days.

/** The day shift's bell: eight 45-minute periods from 9:30 AM, tiffin at 11:45, home at 4:00 PM. */
const BELL: ReadonlyArray<readonly [string, string, string, boolean]> = [
  ['Period 1', '09:30', '10:15', true],
  ['Period 2', '10:15', '11:00', true],
  ['Period 3', '11:00', '11:45', true],
  ['Tiffin', '11:45', '12:15', false],
  ['Period 4', '12:15', '13:00', true],
  ['Period 5', '13:00', '13:45', true],
  ['Period 6', '13:45', '14:30', true],
  ['Period 7', '14:30', '15:15', true],
  ['Period 8', '15:15', '16:00', true],
]

export const bellPeriodId = (n: number) => reviewUuid(150, n + 1)

export function reviewBell(): ClassPeriodListResponseDto {
  return {
    items: BELL.map(([name, start, end, academic], i) => ({
      periodId: bellPeriodId(i),
      schoolId,
      tenantId: reviewUuid(1, 1),
      classPeriodName: name,
      startTime: start,
      endTime: end,
      durationMinutes: academic ? 45 : 30,
      sortOrder: i + 1,
      periodType: academic ? ('instructional' as const) : ('lunch' as const),
      isAcademic: academic,
      createdAt: STAMP,
      updatedAt: STAMP,
    })),
    hasMore: false,
  } as ClassPeriodListResponseDto
}

/**
 * The class's subject Sections with their weekly meetings: Sunday to Thursday
 * the eight periods rotate through the grade's courses, Friday is a half day
 * of four periods, Saturday is off.
 */
export function timetabledSections(school: ReviewSchool, s: ReviewSection): SectionResponseDto[] {
  const subjects = subjectSectionDtos(school).filter((x) => x.gradeLevel === s.grade.key && x.sectionNumber === s.section)
  if (!subjects.length) return []
  const periods = BELL.map((b, i) => [b, i] as const).filter(([b]) => b[3]).map(([, i]) => bellPeriodId(i))
  const meetings = subjects.map(() => [] as { dayOfWeek: number; classPeriodId: string }[])
  for (let day = 0; day <= 5; day++) {
    periods.slice(0, day === 5 ? 4 : 8).forEach((classPeriodId, p) => meetings[(p + day) % subjects.length].push({ dayOfWeek: day, classPeriodId }))
  }
  return subjects.map((x, i) => ({ ...x, meetings: meetings[i] }))
}

const plusDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/**
 * GET /academics/section-attendance?from&to for one class: every school day
 * before today is marked at 10:32 AM by the class teacher; today only when
 * the class has marked. A student is away on a day when their term
 * percentage says so, spread the same way every run.
 */
export function sectionAttendanceRange(school: ReviewSchool, s: ReviewSection, from: string, to: string): SectionAttendanceRangeResponseDto {
  const roster = studentsOf(school, s)
  const dates: SectionAttendanceRangeResponseDto['dates'] = []
  for (let day = from, k = 0; day <= to && day <= REVIEW_TODAY; day = plusDays(day, 1), k++) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
    if (weekday === 6 || REVIEW_HOLIDAYS[day]) continue
    if (day === REVIEW_TODAY) {
      const today = sectionAttendanceDto(school, s).items
      if (today.length) dates.push({ date: day, items: today as SectionAttendanceRangeResponseDto['dates'][number]['items'] })
      continue
    }
    const serial = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
    dates.push({
      date: day,
      items: roster.map((st) => {
        const roll = (serial * 37 + st.index * 101) % 100
        const status = roll >= st.attendancePct + (weekday === 3 ? -4 : 0) ? ('absent' as const) : roll % 17 === 0 ? ('late' as const) : ('present' as const)
        return {
          sectionAttendanceId: reviewUuid(111, serial * 1000 + st.index + 1),
          studentId: st.id,
          studentName: st.fullName,
          schoolId,
          sectionId: s.sectionId,
          academicYearId,
          date: day,
          dayOfWeek: weekday,
          status,
          ...(status === 'absent' && roll % 2 === 0 ? { attendanceEventReason: 'Sick, family told the class teacher' } : {}),
          ...(status === 'late' ? { checkInTime: '09:52' } : {}),
          parentNotified: status === 'absent',
          recordedContext: s.teacher ? { teacherOfRecordId: s.teacher.id, teacherOfRecordName: s.teacher.en } : undefined,
          createdAt: `${day}T04:47:00.000Z`,
          updatedAt: `${day}T04:47:00.000Z`,
        }
      }),
    })
  }
  return { sectionId: s.sectionId, schoolId, from, to, dates }
}
