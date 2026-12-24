/**
 * The student record of the sample school: what the server answers about one student beside the student
 * themself. Family, classes and this year's enrollment are held for everyone. Days, results, earlier
 * years and papers are held for Ethan Carter, the only student the record is drawn for (`RECORD` in
 * `drawn.ts`): for anyone else these are undefined, so a page that asks is told, not shown a guess.
 *
 * Test only: never import this from application code.
 */

import {
  canReadDocument,
  studentDocumentCatalogId,
  type CourseGradeResponseDto,
  type DocumentActorRole,
  type EnrollmentResponseDto,
  type ResultCardResponseDto,
  type SectionAttendanceResponseDto,
  type StudentAttendanceSummaryDto,
  type StudentDocumentResponseDto,
  type StudentFamilyViewDto,
  type StudentGradesResponseDto,
  type StudentProfileResponseDto,
  type StudentResponseDto,
  type StudentSectionResponseDto,
} from '@aibrains/shared-types'
import { SAMPLE, classByKey, enrollmentDto, familyListItem, name, relatedId, sampleClass, sampleFamily, sampleStaff, sampleStudent, sessionPersona, staffNamed, studentDto, studentNamed, userIdOf, type SampleStudent } from '.'
import { SECTIONS, addDays, at, courseDto, daysBetween, isSchoolDay, lessonsOf, sectionAttendance } from './day'
import { RECORD } from './drawn'
import { SAMPLE_EXAMS } from './exams'

const TODAY = SAMPLE.now.date
const drawn = studentNamed(RECORD.student)
const isDrawn = (s: SampleStudent) => s.id === drawn.id
const homeroomTeacher = (s: SampleStudent) => sampleStaff(sampleClass(s.classId).homeroomStaffId)

/** Who the server's role defaults let read each part. Checked against them in sample-school-record.test.ts. */
const STAFF_ROLES = ['librarian', 'staff', 'warden', 'driver', 'helper', 'caretaker']
const LEADERS = ['admin', 'principal', 'vice-principal']
export const RECORD_READERS = {
  'attendance:view': [...LEADERS, 'teacher', ...STAFF_ROLES, 'parent', 'student'],
  'grades:view': [...LEADERS, 'teacher', 'parent', 'student'],
  'result-cards:view': LEADERS,
  'enrollment:view': [...LEADERS, 'teacher', 'parent', 'student'],
  'classwork:view': [...LEADERS, 'teacher', ...STAFF_ROLES, 'counselor', 'parent', 'student'],
} as const
export const readsPart = (part: keyof typeof RECORD_READERS, persona?: string) => !persona || RECORD_READERS[part].includes(persona)

/** The student as their own record gives them, with what a list leaves out. */
export function studentRecord(s: SampleStudent): StudentResponseDto {
  const base = studentDto(s)
  if (!isDrawn(s)) return base
  const { city, state, zipCode } = SAMPLE.school.address
  return {
    ...base,
    stateStudentId: RECORD.stateId,
    contactInfo: { address: { street1: RECORD.address, city, state, zipCode, country: 'USA' } },
    residency: 'day_scholar',
    ethnicity: 'White',
    homeLanguage: 'English',
    medicalInfo: { conditions: [RECORD.health.condition], allergies: [], notes: RECORD.health.notes },
  }
}

export function familyView(s: SampleStudent, ownChildren?: ReadonlySet<string> | null): StudentFamilyViewDto {
  const { children: _children, memberStudentIds: _ids, ...family } = familyListItem(sampleFamily(s.familyId))
  const siblings = sampleFamily(s.familyId).studentIds.filter((id) => id !== s.id && (!ownChildren || ownChildren.has(id))).map(sampleStudent)
  return { family, siblings: siblings.map((x) => ({ studentId: x.id, studentName: name(x), gradeLevel: x.gradeLevel, status: studentDto(x).status })) }
}

/** Their homeroom, then the subject classes a screen names. */
export const classesOf = (s: SampleStudent): StudentSectionResponseDto[] =>
  SECTIONS.filter((x) => x.class.id === s.classId).map(({ dto }) => ({
    studentId: s.id, studentName: name(s), studentNumber: s.studentNumber, currentGradeLevel: s.gradeLevel, sectionId: dto.sectionId, enrolledAt: at(SAMPLE.year.startDate, '08:00'),
    ...(dto.courseId && { courseId: dto.courseId, courseCode: dto.courseCode, courseName: dto.courseName }),
    sectionName: dto.sectionName, ...(dto.primaryTeacherName && { teacherName: dto.primaryTeacherName }), room: dto.roomNumber, roomNumber: dto.roomNumber, meetings: dto.meetings,
  }))

/** Every year at the school, this one first. The years before it are drawn for one student. */
export function enrollmentsOf(s: SampleStudent): EnrollmentResponseDto[] {
  const now = enrollmentDto(s)
  if (!isDrawn(s)) return [now]
  const moved = classByKey('7B').id
  const past = RECORD.years.map((y, i): EnrollmentResponseDto => {
    const { sectionId: _section, ...rest } = now
    const entered = 'entered' in y ? y.entered : `${y.year}-08-25`
    return {
      ...rest, enrollmentId: relatedId(s.id, `e${y.year}000`), academicYearId: relatedId(SAMPLE.year.id, `${y.year}0000`), academicYearName: `${y.year}–${String(y.year + 1).slice(2)}`,
      gradeLevel: y.gradeLevel, ...('classKey' in y && { sectionId: moved }), enrollmentType: i ? 'returning' : 'new', status: 'completed', enrollmentDate: entered, createdAt: at(entered, '08:00'), updatedAt: at(entered, '08:00'),
    }
  })
  return [{ ...now, enrollmentDate: SAMPLE.year.startDate, priorEnrollmentId: past[past.length - 1].enrollmentId }, ...past.reverse()]
}

const homeroomOf = (s: SampleStudent) => SECTIONS.find((x) => x.class.id === s.classId && !x.lesson)!

/** The homeroom's mark on each school day from the first one drawn to yesterday. */
const EARLIER_DAYS: readonly SectionAttendanceResponseDto[] = daysBetween(RECORD.attendance.from, addDays(TODAY, -1)).filter(isSchoolDay).map((date) => {
  const { absent, late } = RECORD.attendance
  const reason = absent[date]
  const saved = at(date, '09:41')
  const by = userIdOf(homeroomTeacher(drawn))
  return {
    sectionAttendanceId: relatedId(drawn.id, `a${date.replaceAll('-', '').slice(1)}`), studentId: drawn.id, studentName: name(drawn), schoolId: SAMPLE.school.id, sectionId: homeroomOf(drawn).dto.sectionId, academicYearId: SAMPLE.year.id, date,
    status: date in absent ? 'absent' : late[date] ? 'late' : 'present', ...(late[date] && { checkInTime: late[date] }), ...(reason && { excuseType: 'medical', excuseReason: reason }),
    parentNotified: false, createdAt: saved, updatedAt: saved, createdBy: by, updatedBy: by, version: 1,
  }
})

/** A student's marks, oldest first, in one class or in all of them. */
export function daysOf(s: SampleStudent, { sectionId, from = SAMPLE.year.startDate, to = TODAY }: { sectionId?: string | null; from?: string; to?: string } = {}): SectionAttendanceResponseDto[] | undefined {
  if (!isDrawn(s)) return undefined
  const today = SECTIONS.filter((x) => x.class.id === s.classId).flatMap((x) => sectionAttendance(x, TODAY)).filter((d) => d.studentId === s.id)
  return [...EARLIER_DAYS, ...today].filter((d) => (!sectionId || d.sectionId === sectionId) && d.date >= from && d.date <= to)
}

/** The days counted once each. It starts at the first day drawn, not at the first day of the year. */
export function attendanceSummaryOf(s: SampleStudent): StudentAttendanceSummaryDto | undefined {
  const days = daysOf(s, { sectionId: homeroomOf(s).dto.sectionId })
  if (!days) return undefined
  const count = (status: SectionAttendanceResponseDto['status']) => days.filter((d) => d.status === status).length
  const rate = Math.round(((days.length - count('absent')) / days.length) * 10_000) / 100
  return {
    studentId: s.id, studentName: name(s), schoolId: SAMPLE.school.id, academicYearId: SAMPLE.year.id, totalDays: days.length, present: count('present'), absent: count('absent'), late: count('late'), excused: 0, halfDay: 0,
    attendanceRate: rate, markedRate: rate, expectedRate: rate, expectedDays: days.length, recordedDays: days.length, coveragePct: 100,
    absentDates: days.filter((d) => d.status === 'absent').map((d) => d.date), dateRange: { start: RECORD.attendance.from, end: TODAY },
  }
}

const GPA: Record<string, number> = { 'A+': 4, A: 4, 'B+': 3.3 }
const PUBLISHED = at(RECORD.fall.published, '15:00')
const FALL = SAMPLE_EXAMS.find((e) => e.examName === 'Fall term exams')!
const subjects = RECORD.fall.subjects.map((x, i) => {
  const lesson = lessonsOf(sampleClass(drawn.classId).key).find((l) => l.subject === x.subject)
  return { ...x, courseId: lesson ? courseDto(lesson).courseId : relatedId(drawn.classId, `c9${String(i).padStart(6, '0')}`), teacher: lesson && staffNamed(lesson.teacher) }
})
const total = subjects.reduce((n, x) => n + x.score, 0)
const average = Math.round((subjects.reduce((n, x) => n + GPA[x.letter], 0) / subjects.length) * 100) / 100

/** The published fall card. Unit tests are drawn as published too, with no figure on any screen, so they have none. */
export const FALL_CARD: ResultCardResponseDto = {
  cardId: relatedId(drawn.id, 'cd000001'), tenantId: SAMPLE.tenant.id, schoolId: SAMPLE.school.id, enrollmentId: enrollmentDto(drawn).enrollmentId, studentId: drawn.id,
  studentIdentity: { legalName: name(drawn), gradeLevel: drawn.gradeLevel }, examId: FALL.examId, termId: FALL.termId, academicYearId: SAMPLE.year.id,
  courseScores: subjects.map((x, i) => ({
    courseId: x.courseId, examCourseId: relatedId(FALL.examId, `e9${String(i + 1).padStart(6, '0')}`), subjectArea: x.area, courseName: x.subject,
    rawScore: x.score, maxMarks: 100, classAverage: x.classAverage, grade: x.letter, gpa: GPA[x.letter], isPassing: true,
  })),
  totalScore: total, totalMaxMarks: subjects.length * 100, termGpa: average, overallGrade: 'A', percentage: Math.round((total / subjects.length) * 100) / 100,
  status: 'published', publishedAt: PUBLISHED, isTerminalExam: true, version: 1, createdAt: PUBLISHED, updatedAt: PUBLISHED,
}

/** The same term grades as everyone but the leaders reads them: no class average. A subject whose teacher no screen names has the homeroom teacher. */
export function gradesOf(s: SampleStudent): StudentGradesResponseDto | undefined {
  if (!isDrawn(s)) return undefined
  const grades = subjects.map((x): CourseGradeResponseDto => ({
    gradeId: relatedId(x.courseId, 'd9000001'), studentId: s.id, studentName: name(s), schoolId: SAMPLE.school.id, courseId: x.courseId, courseName: x.subject, teacherId: (x.teacher ?? homeroomTeacher(s)).id,
    academicYearId: SAMPLE.year.id, termId: FALL.termId, numericGrade: x.score, letterGrade: x.letter, gpaPoints: GPA[x.letter], isFinal: true, isPassing: true, publishedAt: PUBLISHED, createdAt: PUBLISHED, updatedAt: PUBLISHED,
  }))
  return { studentId: s.id, academicYearId: SAMPLE.year.id, grades, gpa: null }
}

/** What `persona` may read of a student's papers, newest first: the server's own list of kinds decides. */
export function papersOf(s: SampleStudent, persona?: string): StudentDocumentResponseDto[] | undefined {
  if (!isDrawn(s)) return undefined
  const session = persona ? sessionPersona(persona) : undefined
  const role = session?.schoolRole ?? 'TenantAdmin'
  const relation = role === 'Parent' ? 'own_child' : role === 'Student' ? 'self' : session?.persona.staffId === homeroomTeacher(s).id ? 'class_teacher' : 'none'
  return RECORD.papers
    .map((p, i): StudentDocumentResponseDto => ({
      documentId: relatedId(s.id, `e5${String(i).padStart(6, '0')}`), studentId: s.id, schoolId: SAMPLE.school.id, documentType: p.type, fileName: p.file, fileType: p.file.endsWith('.jpg') ? 'image/jpeg' : 'application/pdf', fileSize: 48_000,
      documentTitle: p.title, status: 'ready', uploadedAt: at(p.added, '09:00'), uploadedBy: userIdOf(staffNamed(p.by)), ...('replaced' in p && { replacesDocumentId: relatedId(s.id, 'e5100000') }),
    }))
    .filter((d) => canReadDocument(studentDocumentCatalogId(d.documentType), [role as DocumentActorRole], relation))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
}

/** The record's first read. The server puts the attendance figures on it whatever the reader's role. */
export function profileOf(s: SampleStudent): StudentProfileResponseDto {
  const [now, ...past] = enrollmentsOf(s)
  const year = ({ enrollmentId, academicYearId, academicYearName, gradeLevel, enrollmentDate, status }: EnrollmentResponseDto) => ({ enrollmentId, academicYearId, academicYearName, gradeLevel, enrollmentDate, status })
  const days = attendanceSummaryOf(s)
  return {
    ...studentRecord(s),
    currentEnrollment: year(now),
    enrollmentHistory: [now, ...past].map((e) => ({ ...year(e), schoolId: e.schoolId, schoolName: e.schoolName })),
    ...(days && { attendanceSummary: { totalDays: days.totalDays, present: days.present, absent: days.absent, late: days.late, excused: days.excused, attendanceRate: days.attendanceRate } }),
  }
}
