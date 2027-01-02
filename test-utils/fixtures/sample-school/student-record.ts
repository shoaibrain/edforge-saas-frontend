/**
 * One student's record as the server answers it: the design's Ethan Carter (academics/students/record).
 * Identity, family and school days come from the data file; the health line, the home address and the
 * three marked days are the figures that screen draws.
 */
import type { AttendanceResponseDto, StudentProfileResponseDto } from '@aibrains/shared-types'
import { SAMPLE, enrollmentDto, name, relatedId, sampleClass, sampleFamily, sampleStaff, studentDto, studentNamed, type SampleStudent } from '.'
import { daysBetween, isSchoolDay } from './day'

const ETHAN = 'Ethan Carter'
const isEthan = (s: SampleStudent) => name(s) === ETHAN

/** The first school day the screen's attendance starts on. */
const MARKED_FROM = '2026-11-02'
const ABSENT: Record<string, string | undefined> = { '2027-01-20': undefined, '2027-01-28': 'Sick, his mother told Claire Greene' }
const LATE: Record<string, string> = { '2027-01-12': '09:42' }

const HEALTH = {
  allergies: ['peanut', 'tree nuts', 'shellfish', 'sesame', 'penicillin', 'latex'],
  conditions: ['Asthma, mild'],
  notes: "Inhaler in the nurse's room. Let him rest during PE if he asks.",
}

/** `health` false leaves the health record out and says so, as the server does for a reader without it. */
export function studentProfileDto(s: SampleStudent, { health = true } = {}): StudentProfileResponseDto {
  const c = sampleClass(s.classId)
  const current = enrollmentDto(s)
  const year = (e: typeof current) => ({ enrollmentId: e.enrollmentId, academicYearId: e.academicYearId, academicYearName: e.academicYearName, gradeLevel: e.gradeLevel, enrollmentDate: e.enrollmentDate, status: e.status })
  const earlier = isEthan(s)
    ? [
        { back: 1, academicYearName: '2025–26', enrollmentDate: '2025-08-25' },
        { back: 2, academicYearName: '2024–25', enrollmentDate: s.enrollmentDate },
      ].map(({ back, ...y }) => ({
        ...y,
        enrollmentId: relatedId(s.id, `e000000${back}`),
        academicYearId: relatedId(SAMPLE.year.id, `f000000${back}`),
        gradeLevel: String(Number(s.gradeLevel) - back),
        schoolId: SAMPLE.school.id,
        schoolName: SAMPLE.school.name,
        status: 'completed',
      }))
    : []
  return {
    ...studentDto(s),
    ...(isEthan(s) && { contactInfo: { address: { street1: 'Briar Hill 3', city: 'Ridgeton' } } }),
    ...(isEthan(s) && health && { medicalInfo: HEALTH }),
    ...(!health && { withheldFields: ['medicalInfo'] }),
    currentEnrollment: year(current),
    enrollmentHistory: [{ ...year(current), schoolId: SAMPLE.school.id, schoolName: SAMPLE.school.name }, ...earlier],
    classrooms: [{ classroomId: c.id, name: c.name, teacherName: name(sampleStaff(c.homeroomStaffId)) }],
  }
}

/** Ethan's marked school days up to today; nobody else's are held, and the server answers those with none. */
export function studentAttendance(studentId: string, from: string | null, to: string | null): AttendanceResponseDto[] {
  const s = studentNamed(ETHAN)
  if (studentId !== s.id) return []
  const start = from && from > MARKED_FROM ? from : MARKED_FROM
  const end = to && to < SAMPLE.now.date ? to : SAMPLE.now.date
  return daysBetween(start, end)
    .filter(isSchoolDay)
    .map((date) => {
      const at = `${date}T15:00:00.000Z`
      return {
        attendanceId: relatedId(s.id, date.replaceAll('-', '')),
        studentId: s.id,
        schoolId: SAMPLE.school.id,
        academicYearId: SAMPLE.year.id,
        date,
        status: date in ABSENT ? 'absent' : date in LATE ? 'late' : 'present',
        attendanceType: 'daily',
        ...(ABSENT[date] && { notes: ABSENT[date] }),
        ...(LATE[date] && { checkInTime: LATE[date] }),
        parentNotified: false,
        locationVerified: false,
        createdAt: at,
        updatedAt: at,
      }
    })
}

/** The one line staff without the health record read; the nurse wrote Ethan's. No student named: every one the reader looks after. */
export function healthAlerts(studentId: string | null, mine: ReadonlySet<string> | null = null) {
  const s = studentNamed(ETHAN)
  const asked = (!studentId || studentId === s.id) && (!mine || mine.has(s.id))
  const items = asked ? [{ studentId: s.id, studentName: name(s), alert: 'Asthma · inhaler in the nurse’s room', source: 'nurse' as const, updatedAt: '2027-01-13T16:00:00.000Z', updatedByName: 'Grace Holloway' }] : []
  return { items }
}

/** The student's brothers and sisters at the school, from the family the data file gives them. */
export function studentFamily(s: SampleStudent) {
  const f = sampleFamily(s.familyId)
  const [first] = f.guardians
  return {
    family: { id: f.id, schoolId: SAMPLE.school.id, name: f.name, primaryContact: { name: name(first), phone: first.phone, email: first.email }, createdBy: SAMPLE.personas[0].userId, createdAt: `${SAMPLE.year.startDate}T08:00:00.000Z`, updatedAt: `${SAMPLE.year.startDate}T08:00:00.000Z` },
    siblings: f.studentIds
      .filter((id) => id !== s.id)
      .map((id) => SAMPLE.students.find((x) => x.id === id)!)
      .map((x) => ({ studentId: x.id, studentName: name(x), gradeLevel: x.gradeLevel, status: 'active' })),
  }
}
