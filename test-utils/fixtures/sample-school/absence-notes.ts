/** Today's absence notes and the text queue, as the design's two screens draw them. */
import { SAMPLE, relatedId, staffNamed, userIdOf } from '.'

const BODY = '{studentFirstName} was marked absent at Alder Ridge School today, {date}. If this is wrong, please call the office at (970) 555-0145.'

export const sampleAbsenceTemplate = () => ({
  schoolId: SAMPLE.school.id,
  language: 'en',
  body: BODY,
  templateVersion: 1,
  approvedBy: userIdOf(staffNamed('Daniel Okafor')),
  approvedAt: '2027-01-22T17:00:00Z',
})

/** Who is left on the queue: child, parent, last four digits, or why no chat can open. */
const QUEUE: Array<[child: string, parent: string, digits: string, blocked?: 'no_phone' | 'no_consent']> = [
  ['Summer Porter', 'Dorothy Porter', '0119'],
  ['Nathan Davis', 'Anthony Davis', '0122'],
  ['Zoe Lee', 'Melissa Lee', '0125'],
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

/** The page's first 25 of a longer morning, the families the design's big queue adds. */
const MORE: typeof QUEUE = [
  ['Grace Sullivan', 'Richard Sullivan', '0201'], ['Olivia Gordon', 'Christopher Gordon', '0202'], ['Emily Johnson', 'Maria Johnson', '0203'],
  ['Colin Ford', 'Mei Ford', '0204'], ['Wyatt Harris', 'Tanya Harris', '0205'], ['Aria Hayes', 'Maria Hayes', '0206'],
]

export const sampleTextQueue = (size = QUEUE.length) => ({
  items: Array.from({ length: size }, (_, i) => QUEUE[i] ?? MORE[(i - QUEUE.length) % MORE.length]!).map(([child, parent, digits, blockedReason], i) => ({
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

/** The 14 children the notes screen draws as absent, in their homerooms. */
const ABSENT: Array<[child: string, classroom: string]> = [
  ['Zoe Lee', 'Grade 1'], ['Theo Hunt', 'Grade 2'], ['James Alvarez', 'Grade 3 A'], ['Noah Graham', 'Grade 4 A'], ['Evelyn Chen', 'Grade 4 A'],
  ['Naomi Wood', 'Grade 5 A'], ['Andrew Morales', 'Grade 5 A'], ['Allison Turner', 'Grade 6 A'], ['Priya Taylor', 'Grade 6 A'], ['Marcus Richardson', 'Grade 7 B'],
  ['Summer Porter', 'Grade 8 A'], ['Ruby Peterson', 'Grade 8 A'], ['Nathan Davis', 'Grade 9 B'], ['Theo Richardson', 'Grade 10 A'],
]

export const sampleAbsences = () =>
  ABSENT.map(([child, classroom], i) => ({
    studentId: relatedId(SAMPLE.school.id, `ab5e00${String(i).padStart(2, '0')}`),
    studentName: child,
    status: 'absent',
    classroomName: classroom,
  }))

/** Who the dry run says can't get a text, as the screen marks them. */
export const HOLDS: Readonly<Record<string, string>> = { 'Andrew Morales': 'no_phone', 'Theo Richardson': 'no_consent' }
