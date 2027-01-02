/**
 * The museum trip form and what Grade 8's families answered, as the approved Who answered screen
 * draws it on Wednesday, Feb 10: 26 yes, 3 no, 4 not yet. Test only: never import this from
 * application code.
 */
import type { GuardianFormResponseDto, GuardianFormResponsesListDto } from '@aibrains/shared-types'
import { SAMPLE, familyListItem, name, relatedId, sampleFamily, staffNamed, studentNamed } from '.'
import { SECTIONS, rosterDto } from './day'

const SCHOOL = SAMPLE.school.id
export const TRIP_FORM = relatedId(SCHOOL, 'ab000201')

export const tripForm = (): GuardianFormResponseDto => ({
  formId: TRIP_FORM, schoolId: SCHOOL, title: 'Museum trip, Grade 8', dueDate: '2027-03-01', status: 'published', requiresSignature: true, gradeLevels: ['8'],
  sectionIds: rooms().map((s) => s.dto.sectionId),
  questions: [
    { id: 'go', type: 'yes_no', label: 'May your child join the trip on Friday, Mar 5?', required: true },
    { id: 'lunch', type: 'choice', label: 'Lunch on the day', options: ['packed from home', 'school packed lunch'], required: true },
    { id: 'dome', type: 'yes_no', label: 'Comfortable in the planetarium?', required: false },
    { id: 'note', type: 'text', label: 'Anything the teachers should know', required: false },
  ],
  createdBy: staffNamed('Nathan Lawson').id, createdAt: '2027-02-08T16:00:00.000Z', updatedAt: '2027-02-08T16:00:00.000Z', version: 2,
}) as GuardianFormResponseDto

const parentOf = (child: string) => {
  const guardian = sampleFamily(studentNamed(child).familyId).guardians[0]
  return name(guardian)
}
const rooms = () => SECTIONS.filter((s) => !s.dto.courseId && ['Grade 8 B', 'Grade 8 C'].includes(s.dto.sectionName ?? ''))
// By place in each room's list, as the approved screen marks them: 26 yes, 3 no, 4 not yet.
const MISSING = [[7, 12], [3, 12]]
const SAID_NO = [[4, 14], [9]]
const NOTES: Record<string, string> = {
  '0:0': 'Gets travel sick on winding roads. A seat at the front helps.',
  '0:11': 'Peanut allergy. The medicine is in the school bag.',
  '1:2': 'Asthma. An inhaler is in the bag.',
  '1:13': 'Back by 4:00 for practice, please.',
  '1:14': 'Will bring their own lunch money.',
}

// What a teacher of 8 B and 11 A reads on the end-of-term survey: 31 of 35 families answered.
export const SURVEY_FORM = relatedId(SCHOOL, 'ab000400')
const surveyRooms = () => SECTIONS.filter((s) => !s.dto.courseId && ['Grade 8 B', 'Grade 11 A'].includes(s.dto.sectionName ?? ''))
const SURVEY_MISSING = [[2, 14], [5, 11]]
const SURVEY_NOTES: Record<string, string> = { '0:0': 'More reading time in the library.', '1:1': 'Sports on Fridays for the older classes.', '0:3': 'Art club after school.', '0:5': 'More music.', '0:6': 'Longer lunch break.', '0:8': 'Science projects at home.', '0:9': 'More time outside.', '1:0': 'A second library day.', '1:2': 'Chess club.', '1:3': 'Swimming in the spring.', '1:4': 'Study hall before exams.', '1:6': 'Visits from local artists.' }

export const surveyForm = (): GuardianFormResponseDto => ({
  ...tripForm(), formId: SURVEY_FORM, title: 'End-of-term family survey', dueDate: '2027-02-26', requiresSignature: true, gradeLevels: undefined, sectionIds: undefined,
  questions: [
    { id: 'way', type: 'choice', label: 'How does your child get to school?', options: ['school bus', 'walk', 'family drops them'], required: true },
    { id: 'stop', type: 'yes_no', label: 'Is the bus stop still right?', required: true },
    { id: 'more', type: 'text', label: 'What should the school do more of?', required: false },
  ],
}) as GuardianFormResponseDto

export function surveyResponses(state: string): GuardianFormResponsesListDto {
  const kids = surveyRooms().flatMap((s, room) => rosterDto(s).students.map((k, i) => ({ ...k, room, i })))
  const isMissing = (k: (typeof kids)[number]) => SURVEY_MISSING[k.room]?.includes(k.i)
  if (state === 'missing') {
    const missing = kids.filter(isMissing)
    return { state: 'missing', missingStudentIds: missing.map((k) => k.studentId), missingTotal: missing.length }
  }
  return {
    state: 'answered',
    items: kids.filter((k) => !isMissing(k)).map((k, n) => {
      const note = SURVEY_NOTES[`${k.room}:${k.i}`]
      return {
        formId: SURVEY_FORM, studentId: k.studentId,
        answers: { way: n < 17 ? 'school bus' : n < 22 ? 'walk' : 'family drops them', ...(n < 17 && { stop: n !== 8 }), ...(note && { more: note }) },
        signature: { name: parentOf(k.studentName ?? ''), signedAt: '2027-02-10T02:42:00.000Z', signedBy: k.studentId },
        submittedBy: k.studentId, submittedAt: '2027-02-10T02:42:00.000Z', version: 1,
      }
    }),
  }
}

export function tripResponses(state: string): GuardianFormResponsesListDto {
  const kids = rooms().flatMap((s, room) => rosterDto(s).students.map((k, i) => ({ ...k, room, i })))
  const isMissing = (k: (typeof kids)[number]) => MISSING[k.room].includes(k.i)
  if (state === 'missing') {
    const missing = kids.filter(isMissing)
    return { state: 'missing', missingStudentIds: missing.map((k) => k.studentId), missingTotal: missing.length }
  }
  let coming = -1
  let asked = -1
  return {
    state: 'answered',
    items: kids.filter((k) => !isMissing(k)).map((k) => {
      const go = !SAID_NO[k.room].includes(k.i)
      if (go) coming += 1
      asked += 1
      const note = NOTES[`${k.room}:${k.i}`]
      return {
        formId: TRIP_FORM, studentId: k.studentId,
        answers: { go, ...(go && { lunch: coming < 18 ? 'packed from home' : 'school packed lunch' }), ...(asked < 25 && { dome: asked < 23 }), ...(note && { note }) },
        signature: { name: parentOf(k.studentName ?? ''), signedAt: '2027-02-10T02:42:00.000Z', signedBy: k.studentId },
        submittedBy: k.studentId, submittedAt: '2027-02-10T02:42:00.000Z', version: 1,
      }
    }),
  }
}

/** The families with their adults, as `?include=members` sends them. */
export function familiesWithGuardians() {
  return SAMPLE.families.map((f) => {
    const [g] = f.guardians
    return {
      ...familyListItem(f),
      guardians: [{ key: f.id, firstName: g.firstName, lastName: g.lastName, linkStatus: 'linked', contactMasked: false, students: f.studentIds.map((studentId) => ({ studentId, relationship: g.relation })) }],
    }
  })
}

// The whole school on the end-of-term survey, as a register of answered over families in each class: 6 B is furthest behind.
const REGISTER: ReadonlyArray<readonly [string, ReadonlyArray<readonly [number, number]>]> = [
  ['Kindergarten', [[38, 41], [36, 40]]], ['1', [[52, 60], [49, 58], [44, 57]]], ['2', [[51, 59], [47, 58], [50, 60]]],
  ['3', [[46, 57], [41, 56], [48, 55]]], ['4', [[47, 58], [39, 57], [45, 56]]], ['5', [[44, 55], [40, 56], [46, 54]]],
  ['6', [[43, 52], [27, 51], [41, 50]]], ['7', [[33, 36], [31, 35], [39, 48]]], ['8', [[38, 49], [35, 48], [37, 47]]],
  ['9', [[32, 36], [29, 37], [34, 45]]], ['10', [[31, 34], [30, 34], [28, 33]]],
]
const ROOMS = REGISTER.flatMap(([grade, rooms]) => rooms.map(([done, total], i) => ({
  sectionId: `register-${grade}-${'ABC'[i]}`,
  sectionName: `${grade === 'Kindergarten' ? grade : `Grade ${grade}`} ${'ABC'[i]}`,
  gradeLevel: grade,
  done,
  students: Array.from({ length: total }, (_, n) => ({ studentId: `register-${grade}-${i}-${n}`, studentName: `Student ${n + 1}` })),
})))

export const schoolSurveyForm = (): GuardianFormResponseDto => ({ ...surveyForm(), sectionIds: undefined, gradeLevels: undefined })
export const schoolSurveySections = () => ({ items: ROOMS.map(({ sectionId, sectionName, gradeLevel }) => ({ sectionId, sectionName, gradeLevel })) })
export const schoolSurveyRoster = (sectionId: string) => ({ students: ROOMS.find((r) => r.sectionId === sectionId)?.students ?? [] })

export function schoolSurveyResponses(state: string): GuardianFormResponsesListDto {
  if (state === 'missing') {
    const missing = ROOMS.flatMap((r) => r.students.slice(r.done))
    return { state: 'missing', missingStudentIds: missing.map((k) => k.studentId), missingTotal: missing.length }
  }
  return {
    state: 'answered',
    items: ROOMS.flatMap((r) => r.students.slice(0, r.done)).map((k) => ({
      formId: SURVEY_FORM, studentId: k.studentId, answers: { way: 'school bus', stop: true },
      signature: { name: 'A parent', signedAt: '2027-02-10T02:42:00.000Z', signedBy: k.studentId },
      submittedBy: k.studentId, submittedAt: '2027-02-10T02:42:00.000Z', version: 1,
    })),
  }
}

/**
 * A form nothing has come back on yet. The empty state sets it and lets the school
 * answer, since only the school knows whose form the signed-in person reads.
 */
export const answersBack = { none: false }

export function noneBack(read: (state: string) => GuardianFormResponsesListDto, state: string): GuardianFormResponsesListDto {
  if (state !== 'missing') return { state: 'answered', items: [] }
  const missing = read('missing')
  const answered = read('answered')
  const ids = [...(missing.state === 'missing' ? missing.missingStudentIds : []), ...(answered.state === 'answered' ? answered.items.map((i) => i.studentId) : [])]
  return { state: 'missing', missingStudentIds: ids, missingTotal: ids.length }
}
