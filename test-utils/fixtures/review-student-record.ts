/**
 * The student record (academics-students-record) over the review school, in
 * the API's own response shapes: Aarav Thapa of Grade 7 B, the student the
 * approved screen shows.
 *
 * The term the record reads is the review school's second term (from
 * 2026-09-16), up to REVIEW_TODAY (1 Poush 2083). The dates below are the
 * design's Bikram Sambat days in AD: absent 3, 17 and 28 Mangsir, late 11
 * Ashwin and 9 and 22 Mangsir, Dashain and Tihar off from 20 Ashwin to 8
 * Kartik, Saturdays off.
 */

import { REVIEW_EXAMS, REVIEW_IDS, REVIEW_TODAY, reviewUuid, type ReviewSchool, type ReviewStudent } from './review-school'
import { resultCardDtos, studentDto } from './review-school-api'

type ResultCard = ReturnType<typeof resultCardDtos>[number]

const { schoolId, tenantId, academicYearId, termId } = REVIEW_IDS

export const RECORD_TERM_START = '2026-09-16'
const HOLIDAYS = { from: '2026-10-06', to: '2026-10-25', name: 'Dashain and Tihar' }
const ABSENT: Readonly<Record<string, string | undefined>> = {
  '2026-11-19': 'Sick, guardian called',
  '2026-12-03': undefined,
  '2026-12-14': 'Sick, guardian told the class teacher',
}
const LATE = ['2026-09-27', '2026-11-25', '2026-12-08']

export const FIRST_TERMINAL = REVIEW_EXAMS.find((e) => e.en === 'First terminal exam')!

/** Marks out of 100 and the class average, by course name, from the design. */
const MARKS: Readonly<Record<string, readonly [number, string, number]>> = {
  English: [78, 'B+', 71],
  Nepali: [84, 'A', 76],
  Mathematics: [91, 'A+', 64],
  'Science and technology': [88, 'A', 70],
  'Social studies and human values': [72, 'B+', 74],
  Computer: [81, 'A', 79],
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

const isSaturday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() === 6
const isHoliday = (day: string) => day >= HOLIDAYS.from && day <= HOLIDAYS.to

export function recordStudent(school: ReviewSchool): ReviewStudent {
  return school.students.find((s) => s.gradeKey === '7' && s.section === 'B' && s.roll === 1) ?? school.students[0]
}

export function studentProfileDto(school: ReviewSchool, s: ReviewStudent) {
  const section = school.sections.find((x) => x.sectionId === s.sectionId)
  const base = studentDto(s)
  const own = s.id === recordStudent(school).id
  return {
    ...base,
    guardians: s.state === 'review' ? base.guardians?.map((g) => ({ ...g, phone: '' })) : base.guardians,
    contactInfo: own ? { address: { street1: 'Shantinagar tole', wardNumber: '34', municipality: 'Kathmandu Metropolitan City', district: 'Kathmandu' } } : undefined,
    medicalInfo: own ? { allergies: ['Peanuts'], conditions: ['Mild asthma'], medications: ['Inhaler, kept with the class teacher'] } : undefined,
    emergencyContacts: own ? [{ name: 'Hari Thapa', relationship: 'uncle', phone: '9851023344', priority: 1 }] : [],
    currentEnrollment: { enrollmentId: reviewUuid(80, s.index + 1), academicYearId, gradeLevel: s.gradeKey, enrollmentDate: '2026-04-14', status: 'enrolled' },
    classrooms: section ? [{ classroomId: section.sectionId, name: `${section.grade.en} ${section.section}`, teacherName: section.teacher?.en }] : [],
  }
}

/** GET /academics/attendance/school-calendar: every day of the range, with Saturdays and the festival off. */
export function schoolCalendar(from: string, to: string) {
  return {
    days: daysBetween(from, to).map((date) =>
      isSaturday(date) ? { date, isInstructionalDay: false, reason: 'weekend' } : isHoliday(date) ? { date, isInstructionalDay: false, reason: 'holiday', name: HOLIDAYS.name } : { date, isInstructionalDay: true },
    ),
  }
}

/** GET /academics/attendance/student/:id: the student's school marks for the range, never past today. */
export function studentAttendance(s: ReviewStudent, from: string, to: string) {
  const end = to < REVIEW_TODAY ? to : addDays(REVIEW_TODAY, -1)
  return daysBetween(from < RECORD_TERM_START ? RECORD_TERM_START : from, end)
    .filter((date) => !isSaturday(date) && !isHoliday(date))
    .map((date) => ({
      studentId: s.id,
      studentName: s.fullName,
      date,
      status: date in ABSENT ? 'absent' : LATE.includes(date) ? 'late' : 'present',
      notes: ABSENT[date],
    }))
}

/** GET /academics/students/:id/student-school-associations: admitted to Grade 5 in 2081, then each year since. */
export function studentAssociations(s: ReviewStudent) {
  const years = [
    { n: 2081, entry: '2024-06-30', grade: '5', exit: '2025-04-13' },
    { n: 2082, entry: '2025-04-14', grade: '6', exit: '2026-04-13' },
    { n: 2083, entry: '2026-04-14', grade: s.gradeKey },
  ]
  return {
    items: years.map((y, i) => ({
      studentSchoolAssociationId: reviewUuid(140, s.index * 10 + i + 1),
      schoolId,
      schoolYearId: y.n === 2083 ? academicYearId : reviewUuid(141, y.n),
      schoolYear: { schoolYear: y.n, schoolYearDescription: String(y.n) },
      entryDate: y.entry,
      entryGradeLevelDescriptor: y.grade,
      entryTypeDescriptor: i === 0 ? 'new' : 'next_year',
      exitWithdrawDate: y.exit,
      primarySchool: true,
    })),
  }
}

/** The First terminal card, published 12 Kartik, with each subject's class average. */
export function recordCards(school: ReviewSchool, s: ReviewStudent): ResultCard[] {
  const courses = school.courses.filter((c) => c.gradeKey === s.gradeKey && MARKS[c.en])
  const scores = courses.map((c, i) => {
    const [m, grade, avg] = MARKS[c.en]
    return { courseId: c.id, examCourseId: reviewUuid(142, i + 1), courseName: c.en, rawScore: m, maxMarks: 100, grade, gpa: Math.round((m / 100) * 4 * 100) / 100, isPassing: true, classAverage: avg }
  })
  const total = scores.reduce((a, x) => a + x.rawScore, 0)
  return [
    {
      cardId: reviewUuid(143, s.index + 1),
      tenantId,
      schoolId,
      enrollmentId: reviewUuid(80, s.index + 1),
      studentId: s.id,
      studentIdentity: { legalName: s.fullName, gradeLevel: s.gradeKey },
      examId: FIRST_TERMINAL.id,
      termId,
      academicYearId,
      courseScores: scores,
      totalScore: total,
      totalMaxMarks: scores.length * 100,
      termGpa: 3.45,
      overallGrade: 'A',
      classRank: 6,
      sectionRank: 6,
      status: 'published',
      publishedAt: '2026-10-29T06:00:00.000Z',
      isTerminalExam: true,
      version: 1,
      createdAt: '2026-10-29T06:00:00.000Z',
      updatedAt: '2026-10-29T06:00:00.000Z',
    } as ResultCard,
  ]
}
