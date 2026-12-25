/**
 * The museum trip form and what Grade 8's families answered, as the approved Who answered screen
 * draws it on Wednesday, Feb 10: 26 yes, 3 no, 4 not yet. Test only: never import this from
 * application code.
 */
import type { GuardianFormResponseDto, GuardianFormResponsesListDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, staffNamed } from '.'
import { SECTIONS, rosterDto } from './day'

const SCHOOL = SAMPLE.school.id
export const TRIP_FORM = relatedId(SCHOOL, 'ab000201')

export const tripForm = (): GuardianFormResponseDto => ({
  formId: TRIP_FORM, schoolId: SCHOOL, title: 'Museum trip, Grade 8', dueDate: '2027-03-01', status: 'published', requiresSignature: true, gradeLevels: ['8'],
  questions: [
    { id: 'go', type: 'yes_no', label: 'May your child join the trip on Friday, Mar 5?', required: true },
    { id: 'lunch', type: 'choice', label: 'Lunch on the day', options: ['packed from home', 'school packed lunch'], required: true },
    { id: 'note', type: 'text', label: 'Anything the teachers should know', required: false },
  ],
  createdBy: staffNamed('Nathan Lawson').id, createdAt: '2027-02-08T16:00:00.000Z', updatedAt: '2027-02-08T16:00:00.000Z', version: 2,
}) as GuardianFormResponseDto

const NOTES = ['Gets travel sick on winding roads. A seat at the front helps.', 'Peanut allergy. The medicine is in the school bag.', 'Asthma. An inhaler is in the bag.']

export function tripResponses(state: string): GuardianFormResponsesListDto {
  const kids = SECTIONS.filter((s) => s.dto.sectionName?.includes('8')).flatMap((s) => rosterDto(s).students)
  const missing = kids.filter((_, i) => i % 9 === 7)
  if (state === 'missing') return { state: 'missing', missingStudentIds: missing.map((k) => k.studentId), missingTotal: missing.length }
  return {
    state: 'answered',
    items: kids.filter((k) => !missing.includes(k)).map((k, i) => ({
      formId: TRIP_FORM, studentId: k.studentId,
      answers: { go: i % 10 !== 4, ...(i % 10 !== 4 && { lunch: i % 3 === 2 ? 'school packed lunch' : 'packed from home' }), ...(NOTES[i] && { note: NOTES[i] }) },
      signature: { name: `${k.studentName?.split(' ').slice(-1)[0]} family`, signedAt: '2027-02-10T02:42:00.000Z', signedBy: k.studentId },
      submittedBy: k.studentId, submittedAt: '2027-02-10T02:42:00.000Z', version: 1,
    })),
  }
}
