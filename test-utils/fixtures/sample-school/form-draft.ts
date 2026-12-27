/**
 * The draft permission form the approved "Make a form" screen shows, saved at 10:41 AM on
 * Wednesday, Feb 10, for 8 B and 8 C. Test only: never import this from application code.
 */
import type { GuardianFormResponseDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, staffNamed } from '.'
import { sectionsSummary } from './day'

export const DRAFT_FORM = relatedId(SAMPLE.school.id, 'ab000301')

export function draftForm(): GuardianFormResponseDto {
  return {
    formId: DRAFT_FORM,
    schoolId: SAMPLE.school.id,
    title: 'Museum trip, Grade 8',
    body: '8 B and 8 C visit the Front Range Science Museum on Friday, Mar 5 for the rocks and minerals hall and the planetarium show. The bus leaves school at 8:00 AM and is back by 3:30 PM. The school pays for entry. Send a water bottle.',
    dueDate: '2027-03-01',
    status: 'draft',
    requiresSignature: true,
    sectionIds: sectionsSummary().items.filter((s) => !s.courseId && (s.sectionName === 'Grade 8 B' || s.sectionName === 'Grade 8 C')).map((s) => s.sectionId),
    questions: [
      { id: 'q1', type: 'yes_no', label: 'May your child join the Grade 8 trip to the science museum on Friday, Mar 5?', required: true },
      { id: 'q2', type: 'choice', label: 'Lunch on the day', options: ['Packed from home', 'School packed lunch'], required: true },
      { id: 'q3', type: 'yes_no', label: 'Is your child comfortable in the planetarium?', required: false },
      { id: 'q4', type: 'text', label: 'Anything the teachers should know: allergies, medicine, travel sickness', required: false },
    ],
    version: 1,
    createdAt: '2027-02-10T17:30:00Z',
    updatedAt: '2027-02-10T17:41:00Z',
    createdBy: staffNamed('Nathan Lawson').id,
  }
}
