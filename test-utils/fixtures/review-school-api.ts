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
  AttendanceBacklogResponseDto,
  AttendanceOverviewResponseDto,
  ClassPeriodListResponseDto,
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
} from '@aibrains/shared-types'
import {
  EXAM_DAYS,
  REVIEW_IDS,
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

/**
 * The teacher's day the Classes frame draws: Science in 7 B now (until 10:30 AM), in 8 A at 11:15 AM and in 7 A at
 * 1:00 PM, Sunday to Friday. Only Sita Gurung's Science sections meet on it.
 */
const TEACHER_PERIODS = [
  ['2', '09:45', '10:30', 2],
  ['3', '11:15', '12:00', 3],
  ['5', '13:00', '13:45', 5],
] as const
const SITA_SCIENCE: Readonly<Record<string, string>> = { '7B': '2', '8A': '3', '7A': '5' }

export function teacherClassPeriods(): ClassPeriodListResponseDto {
  return {
    items: TEACHER_PERIODS.map(([n, startTime, endTime, sortOrder]) => ({
      periodId: reviewUuid(95, Number(n)),
      tenantId,
      schoolId,
      classPeriodName: `Period ${n}`,
      startTime,
      endTime,
      durationMinutes: 45,
      periodType: 'instructional',
      isAcademic: true,
      sortOrder,
      createdAt: STAMP,
      updatedAt: STAMP,
    })),
    hasMore: false,
  } as ClassPeriodListResponseDto
}

/** Subject sections with the teacher's Science meetings on the frame's periods (the rest keep none). */
export function subjectSectionsWithTimetable(school: ReviewSchool): SectionResponseDto[] {
  const science = new Set(school.courses.filter((c) => c.subject === 'Science').map((c) => c.id))
  return subjectSectionDtos(school).map((dto) => {
    const s = school.sections.find((x) => x.grade.key === dto.gradeLevel && x.section === dto.sectionNumber)
    const period = s && science.has(dto.courseId ?? '') ? SITA_SCIENCE[`${s.grade.key}${s.section}`] : undefined
    return period ? { ...dto, meetings: [0, 1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, classPeriodId: reviewUuid(95, Number(period)) })) } : dto
  })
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
