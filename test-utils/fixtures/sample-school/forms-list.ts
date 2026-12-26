/**
 * The forms the approved Family forms screen lists on Wednesday, Feb 10: two that families are
 * answering, one draft and two closed, then seven more for the busy school. Test only: never
 * import this from application code.
 */
import type { GuardianFormResponseDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, staffNamed } from '.'
import { sectionsSummary } from './day'
import { DRAFT_FORM } from './form-draft'
import { TRIP_FORM } from './form-answers'

type Drawn = { title: string; due: string; status: GuardianFormResponseDto['status']; grades?: string[]; rooms?: string[]; id?: string }

const USUAL: Drawn[] = [
  { title: 'End-of-term family survey', due: '2027-02-26', status: 'published' },
  { title: 'Museum trip, Grade 8', due: '2027-03-01', status: 'published', rooms: ['8 B', '8 C'], id: TRIP_FORM },
  { title: 'Spring activities: getting home', due: '2027-03-12', status: 'draft', grades: ['6', '7', '8'], id: DRAFT_FORM },
  { title: 'Reading at home', due: '2027-01-22', status: 'closed', grades: ['1', '2', '3'] },
  { title: 'Winter concert: who is coming', due: '2026-12-11', status: 'closed' },
]

const MORE: Drawn[] = [
  { title: 'Swimming lessons, Grade 4', due: '2027-02-19', status: 'published', rooms: ['4 A', '4 B'] },
  { title: 'Permission to join the spring retreat', due: '2027-03-03', status: 'published', grades: ['11'] },
  { title: 'Allergies and medicine at school', due: '2027-03-05', status: 'published', grades: ['1', '2', '3', '4', '5'] },
  { title: 'College visit day', due: '2027-03-09', status: 'draft', grades: ['12'] },
  { title: 'Theater trip, Grade 10', due: '2027-01-28', status: 'closed', rooms: ['10 A', '10 B'] },
  { title: 'Lab safety agreement', due: '2027-01-15', status: 'closed', grades: ['9', '10', '11', '12'] },
  { title: 'Choosing a language for next year', due: '2026-12-18', status: 'closed', grades: ['7'] },
]

export function formsList(busy = false): GuardianFormResponseDto[] {
  const rooms = sectionsSummary().items.filter((s) => !s.courseId)
  return (busy ? [...USUAL, ...MORE] : USUAL).map((f, i) => ({
    formId: f.id ?? relatedId(SAMPLE.school.id, `ab0004${String(i).padStart(2, '0')}`),
    schoolId: SAMPLE.school.id,
    title: f.title,
    dueDate: f.due,
    status: f.status,
    requiresSignature: false,
    gradeLevels: f.grades,
    sectionIds: f.rooms && rooms.filter((s) => f.rooms!.includes((s.sectionName ?? '').replace(/^Grade /, ''))).map((s) => s.sectionId),
    questions: [{ id: 'q1', type: 'yes_no', label: 'Will your child take part?', required: true }],
    createdBy: staffNamed('Nathan Lawson').id,
    createdAt: '2027-02-01T16:00:00.000Z',
    updatedAt: '2027-02-01T16:00:00.000Z',
    version: 1,
  }) as GuardianFormResponseDto)
}
