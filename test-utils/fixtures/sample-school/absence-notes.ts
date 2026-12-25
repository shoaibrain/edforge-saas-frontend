/** Today's absence notes and the text queue, as the design's two screens draw them. */
import { SAMPLE, relatedId } from '.'

const BODY = '{studentFirstName} was marked absent at Alder Ridge School today, {date}. If this is wrong, please call the office at (970) 555-0145.'

export const sampleAbsenceTemplate = () => ({
  schoolId: SAMPLE.school.id,
  language: 'en',
  body: BODY,
  templateVersion: 1,
  approvedBy: relatedId(SAMPLE.school.id, 'daniel'),
  approvedAt: '2027-01-22T17:00:00Z',
})

/** Who is left on the queue: child, parent, last four digits, or why no chat can open. */
const QUEUE: Array<[child: string, parent: string, digits: string, blocked?: 'no_phone' | 'no_consent']> = [
  ['Naomi Wood', 'Angela Wood', '0128'],
  ['Allison Turner', 'Craig Turner', '0148'],
  ['Theo Hunt', 'Jennifer Hunt', '0152'],
  ['Evelyn Chen', 'Lisa Chen', '0163'],
  ['Ruby Peterson', 'Amanda Peterson', '0171'],
  ['Andrew Morales', 'Robert Morales', '', 'no_phone'],
  ['Noah Graham', 'Daniel Graham', '0184'],
  ['Marcus Richardson', 'Rebecca Richardson', '0190'],
  ['Priya Taylor', 'Melissa Taylor', '0196'],
  ['Theo Richardson', 'Jennifer Richardson', '0107', 'no_consent'],
  ['James Alvarez', 'Eric Alvarez', '0113'],
]

export const sampleTextQueue = () => ({
  items: QUEUE.map(([child, parent, digits, blockedReason], i) => ({
    sendId: relatedId(SAMPLE.school.id, 'a0000001'),
    party: `guardian#${i}`,
    queuedAt: '2027-02-10T16:12:00Z',
    title: 'Absent today',
    guardianName: parent,
    studentName: child,
    ...(blockedReason
      ? { blockedReason }
      : { link: `https://wa.me/1970555${digits}?text=${encodeURIComponent(`Absent today\n${BODY.replace('{studentFirstName}', child.split(' ')[0]!).replace('{date}', 'Wednesday, Feb 10')}`)}` }),
  })),
})

/** Today's absent children, for the notes page: the queue's families by classroom. */
export const sampleAbsences = () =>
  QUEUE.map(([child], i) => ({
    studentId: relatedId(SAMPLE.school.id, `ab5e00${String(i).padStart(2, '0')}`),
    studentName: child,
    status: 'absent',
    classroomName: ['Grade 5 A', 'Grade 6 B', 'Grade 8 C'][i % 3],
  }))
