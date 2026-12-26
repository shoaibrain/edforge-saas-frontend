import type { GuardianFormResponseDto, GuardianFormStudentResponseDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, studentNamed } from './index'
import { at } from './day'

const sarah = SAMPLE.personas.find((p) => p.id === 'parent')!.userId
const form = (n: number, over: Pick<GuardianFormResponseDto, 'title' | 'body' | 'dueDate' | 'questions'>, children: string[]): GuardianFormResponseDto => ({
  formId: `f0000000-0000-4000-8000-00000000000${n}`,
  schoolId: SAMPLE.school.id,
  requiresSignature: true,
  status: 'published',
  children: children.map((who) => ({ studentId: studentNamed(who).id })),
  createdBy: relatedId(sarah, 'b0000000'),
  createdAt: at('2027-02-08', '08:40'),
  updatedAt: at('2027-02-08', '08:40'),
  version: 1,
  ...over,
})

export const TRIP_FORM = form(
  1,
  {
    title: 'Museum trip, Grade 8',
    body: '8 B and 8 C visit the Front Range Science Museum on Friday, Mar 5 for the rocks and minerals hall and the planetarium show. The bus leaves school at 8:00 AM and is back by 3:30 PM. The school pays for entry. Send a water bottle.',
    dueDate: '2027-03-01',
    questions: [
      { id: 'join', type: 'yes_no', required: true, label: 'May your child join the Grade 8 trip to the science museum on Friday, Mar 5?' },
      { id: 'lunch', type: 'choice', required: true, label: 'Lunch on the day', options: ['Packed from home', 'School packed lunch'] },
      { id: 'planetarium', type: 'yes_no', required: false, label: 'Is your child comfortable in the planetarium?' },
      { id: 'notes', type: 'text', required: false, label: 'Anything the teachers should know: allergies, medicine, travel sickness' },
    ],
  },
  ['Ethan Carter'],
)

export const PHOTO_FORM = form(
  2,
  {
    title: 'Photo day consent',
    body: 'Photo day is Thursday, Feb 25. A photographer takes each child’s school photo for their record and the yearbook.',
    dueDate: '2027-02-18',
    questions: [
      { id: 'record', type: 'yes_no', required: true, label: 'May the school take your child’s photo for their school record?' },
      { id: 'yearbook', type: 'yes_no', required: true, label: 'May the photo appear in the yearbook other families see?' },
    ],
  },
  ['Ethan Carter', 'Anna Carter'],
)

export const sentResponse = (formId: string, studentId: string): GuardianFormStudentResponseDto => ({
  formId,
  studentId,
  answers: formId === PHOTO_FORM.formId ? { record: true, yearbook: true } : { join: true, lunch: 'Packed from home', planetarium: true, notes: 'Gets travel sick on winding roads. A seat at the front helps.' },
  signature: { name: 'Sarah Carter', signedAt: at('2027-02-09', '19:42'), signedBy: sarah },
  submittedBy: sarah,
  submittedAt: at('2027-02-09', '19:42'),
  version: 1,
})
