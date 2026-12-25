/**
 * The Students list of the sample school: each student's term attendance, class, review state and
 * place in the list, as the approved Students screens draw them (`drawn.ts`), in the published shape.
 *
 * Test only: never import this from application code.
 */

import type { DuplicateCandidatesResponseDto, MovementDto, StudentListItemDto, StudentResponseDto } from '@aibrains/shared-types'
import { SAMPLE, classByKey, joinedOn, name, relatedId, sampleClass, sectionDto, studentDto, studentNamed, studentsOf, type SampleStudent } from '.'
import { DAYS_FOR_RATE, LEFT_ON, LIST_CLASS_ORDER, LIST_FIRST, LIST_NEXT, LIST_RATES, LOW_RATE, NAMED_RATES, NO_PARENT_PHONE, SECOND_RECORDS, TEACHER_LEAVE_CLASSES, TEACHER_LIST_CLASSES, TEACHER_REVIEW_PLACE } from './drawn'
import { lessonsOf, lessonSectionDto } from './day'

/** Who the list is drawn for: the leaders also see possible second records, a teacher only their own three classes. */
export type StudentsView = 'leader' | 'teacher' | 'office'
export const studentsViewOf = (persona?: string): StudentsView => (persona === 'teacher' ? 'teacher' : ['admin', 'principal', 'vice-principal'].includes(persona ?? '') ? 'leader' : 'office')

/** One student from each class in turn, until every class is read to its end. */
function inTurn(classKeys: readonly string[]): SampleStudent[] {
  const classes = classKeys.map((key) => studentsOf(classByKey(key)))
  return Array.from({ length: Math.max(...classes.map((c) => c.length)) }, (_, i) => classes.flatMap((c) => c[i] ?? [])).flat()
}
const placeInClass = new Map(SAMPLE.classes.flatMap((c) => studentsOf(c).map((s, i) => [s.id, i] as const)))
const byTurn = inTurn(LIST_CLASS_ORDER)
const drawnFirst = [...new Set([...byTurn.slice(0, LIST_FIRST), ...LIST_NEXT.map(studentNamed), ...byTurn, ...SAMPLE.students])]
const placeInList = new Map([...new Set([...byTurn, ...SAMPLE.students])].map((s, i) => [s.id, i]))
const teacherList = inTurn(TEACHER_LIST_CLASSES)

/** The students a view lists, in the order its screen draws them. */
export const studentsListed = (view: StudentsView): readonly SampleStudent[] => (view === 'teacher' ? teacherList : drawnFirst)
/** A teacher's own students on a read that asks for class letters: the three classes the Students screen lists, and the class her leave queue adds. */
export const studentsWithClass = (view: StudentsView): readonly SampleStudent[] => (view === 'teacher' ? [...teacherList, ...studentsOf(classByKey(TEACHER_LEAVE_CLASSES.reads))] : studentsListed(view))
export const byName = (a: { firstName: string; lastName: string }, b: { firstName: string; lastName: string }) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)

/** Percent of the term's marked days the student was in. */
export function termRate(s: SampleStudent, view: StudentsView): number {
  const at = (view === 'teacher' ? placeInClass : placeInList).get(s.id) ?? 0
  const rate = (view === 'teacher' ? undefined : NAMED_RATES[name(s)]) ?? LIST_RATES[at % LIST_RATES.length]
  const drawn = view === 'teacher' ? at < LIST_RATES.length : at < LIST_FIRST || name(s) in NAMED_RATES
  return rate === LOW_RATE && !drawn ? 97 : rate
}

function toReview(s: SampleStudent, view: StudentsView): boolean {
  if (view === 'teacher') return (TEACHER_LIST_CLASSES as readonly string[]).includes(sampleClass(s.classId).key) && placeInClass.get(s.id) === TEACHER_REVIEW_PLACE
  return (NO_PARENT_PHONE as readonly string[]).includes(name(s))
}

type Include = ReadonlySet<string>
const sectionsOf = (classId: string): StudentListItemDto['sections'] =>
  [sectionDto(sampleClass(classId)), ...lessonsOf(sampleClass(classId).key).map(lessonSectionDto)].map((x) => ({ sectionId: x.sectionId, sectionName: x.sectionName ?? '', sectionNumber: x.sectionNumber, ...(x.courseId && { courseId: x.courseId }) }))

function listPhone(s: StudentResponseDto, view: StudentsView) {
  const guardian = s.guardians?.find((g) => g.isPrimary) ?? s.guardians?.[0]
  if (!guardian?.phone) return {}
  const who = { guardianName: `${guardian.firstName} ${guardian.lastName}`, guardianRelationship: guardian.relationship }
  if (view !== 'teacher') return { ...who, guardianPhone: guardian.phone }
  const digits = guardian.phone.replace(/\D/g, '')
  return { ...who, guardianPhone: `${'*'.repeat(digits.length - 3)}${digits.slice(-3)}`, guardianPhoneMasked: true as const }
}

export function studentListItem(s: SampleStudent, view: StudentsView = 'office', include: Include = new Set()): StudentListItemDto {
  const base = studentDto(s)
  const rate = termRate(s, view)
  return {
    ...base,
    ...(view === 'teacher' && { status: 'active' as const }),
    // As the server sends a list row: no number on a guardian; the primary one beside them with whose it is, masked for a teacher (`acadStudentListPhone`).
    guardians: base.guardians?.map(({ phone: _phone, phoneType: _phoneType, email: _email, ...g }) => ({ ...g, hasPhone: !toReview(s, view) })),
    ...(!toReview(s, view) && listPhone(base, view)),
    ...(include.has('sections') && { sections: sectionsOf(s.classId) }),
    ...(include.has('classSection') && sampleClass(s.classId).section && { classSection: sampleClass(s.classId).section }),
    ...(include.has('attendanceRate') && { attendanceRate: { studentId: s.id, rate, ...DAYS_FOR_RATE[rate] } }),
  }
}

const secondId = (of: SampleStudent) => relatedId(of.id, 'd0000000')
/** The second records of three students (To fix 3): no attendance yet, added this month. */
export function secondRecords(include: Include = new Set()): StudentListItemDto[] {
  return SECOND_RECORDS.map((r) => {
    const kept = studentNamed(r.of)
    const c = classByKey(r.classKey)
    const added = `${r.added}T16:00:00.000Z`
    return {
      ...studentListItem(kept, 'leader'),
      studentId: secondId(kept),
      firstName: r.firstName,
      lastName: r.lastName,
      fullName: `${r.firstName} ${r.lastName}`,
      studentNumber: r.studentNumber,
      currentGradeLevel: c.gradeLevel,
      enrollmentDate: r.added,
      createdAt: added,
      updatedAt: added,
      ...(include.has('sections') && { sections: sectionsOf(c.id) }),
      ...(include.has('attendanceRate') && { attendanceRate: { studentId: secondId(kept), presentDays: 0, recordedDays: 0, rate: null } }),
    }
  })
}

export function duplicateCandidates(): DuplicateCandidatesResponseDto {
  const second = new Map(secondRecords().map((r) => [r.studentId, r]))
  const items = SECOND_RECORDS.map((r) => {
    const kept = studentNamed(r.of)
    const pair = [studentListItem(kept, 'leader'), second.get(secondId(kept))!]
    return {
      confidence: r.confidence,
      students: pair.map((s) => ({ studentId: s.studentId, firstName: s.firstName, lastName: s.lastName, studentNumber: s.studentNumber, dateOfBirth: s.dateOfBirth, currentGradeLevel: s.currentGradeLevel, status: s.status })),
      pairs: [{ studentIds: [pair[0].studentId, pair[1].studentId] as [string, string], confidence: r.confidence, reasonCodes: [...r.reasonCodes] }],
    }
  })
  return { items, hasMore: false, total: items.length }
}

/** Who joined and who left between two days. */
export function movementsBetween(from: string, to: string): MovementDto[] {
  const of = (s: SampleStudent) => ({ studentId: s.id, studentName: name(s), gradeLevel: s.gradeLevel, academicYearId: SAMPLE.year.id, enrollmentId: relatedId(s.id, 'e0000000') })
  return SAMPLE.students
    .flatMap((s): MovementDto[] => [
      ...(s.enrollmentDate >= SAMPLE.year.startDate ? [{ kind: 'entry' as const, date: joinedOn(s), ...of(s), enrollmentType: 'new' as const }] : []),
      ...(LEFT_ON[name(s)] ? [{ kind: 'exit' as const, date: LEFT_ON[name(s)], ...of(s), exitStatus: 'withdrawn' as const }] : []),
    ])
    .filter((m) => m.date >= from && m.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date))
}
