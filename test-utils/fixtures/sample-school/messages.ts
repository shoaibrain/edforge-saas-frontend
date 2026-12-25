/** The messages the approved Messages screen draws for the sample school's parent and student. */
import type { ConversationPartyDto } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, studentNamed } from './index'

/** `HH:MM` Mountain time on a February 2027 day. */
const at = (time: string, day = '10') => `2027-02-${day.padStart(2, '0')}T${String(Number(time.slice(0, 2)) + 7).padStart(2, '0')}:${time.slice(3)}:00.000Z`

const persona = (id: 'parent' | 'student') => SAMPLE.personas.find((p) => p.id === id)!
const teacher = (full: string): { party: ConversationPartyDto; label: string } => ({ party: { kind: 'staff', id: SAMPLE.staff.find((s) => name(s) === full)!.id }, label: full })

interface Line {
  mine?: boolean
  at: string
  text: string
}
interface Talk {
  key: string
  with: { party: ConversationPartyDto; label?: string }
  about?: string
  unread: number
  lines: Line[]
}

const office = { party: { kind: 'office', id: SAMPLE.school.id } as ConversationPartyDto, label: 'School office' }

const PARENT_TALKS: Talk[] = [
  {
    key: 'o1',
    with: office,
    about: 'Anna Carter',
    unread: 0,
    lines: [
      { mine: true, at: at('09:52'), text: 'Anna has a dentist appointment on Friday at 11:00 AM. Can she leave at the end of period 2? Her father will collect her.' },
      { at: at('10:06'), text: 'Yes. Her father signs her out at the office counter at 10:50 AM. Laura Patterson knows she is leaving early.' },
      { mine: true, at: at('10:41'), text: 'Does she need a note from the dentist?' },
    ],
  },
  {
    key: 't1',
    with: teacher('Paul Rivera'),
    about: 'Ethan Carter',
    unread: 0,
    lines: [
      { at: at('08:40'), text: 'Grade 8 goes to the science museum on Friday, Mar 5. The form is attached; please sign it and send it back by Monday, Mar 1.' },
      { mine: true, at: at('09:02'), text: 'Thank you. I’ll send it back signed tonight.' },
      { at: at('09:05'), text: 'Here is where the bus stops at the gate on the morning of the trip.' },
    ],
  },
  { key: 't2', with: teacher('Laura Patterson'), about: 'Anna Carter', unread: 0, lines: [{ mine: true, at: at('15:00', '8'), text: 'She has her reading book back now.' }] },
]

const STUDENT_TALKS: Talk[] = [
  { key: 't3', with: teacher('Paul Rivera'), unread: 1, lines: [{ at: at('09:48'), text: 'Bring your signed trip form to Room 205 by Friday.' }] },
  { key: 't4', with: teacher('Richard Brennan'), unread: 0, lines: [{ at: at('15:00', '9'), text: 'Your name is on the sports week list.' }] },
]

export function sampleTalks(who: 'parent' | 'student') {
  const p = persona(who)
  const me: ConversationPartyDto = who === 'parent' ? { kind: 'guardian', id: p.userId } : { kind: 'student', id: p.studentId! }
  return (who === 'parent' ? PARENT_TALKS : STUDENT_TALKS).map((t) => {
    const items = t.lines.map((l, i) => ({ seq: i + 1, sender: l.mine ? me : t.with.party, text: l.text, sentAt: l.at }))
    const last = items[items.length - 1]
    return {
      conversation: {
        conversationId: relatedId(SAMPLE.school.id, `c0${t.key}`.padEnd(8, '0').replace(/[^0-9a-f]/g, 'd')),
        schoolId: SAMPLE.school.id,
        kind: 'direct' as const,
        members: [{ party: me, label: `${p.firstName} ${p.lastName}` }, t.with],
        ...(t.about ? { studentId: studentNamed(t.about).id } : {}),
        lastSeq: last.seq,
        lastMessageAt: last.sentAt,
        lastMessagePreview: last.text,
        unread: t.unread,
        createdAt: items[0].sentAt,
      },
      messages: { items, reads: [{ party: me, lastReadSeq: t.unread ? 0 : last.seq }] },
    }
  })
}

interface Note {
  child?: string
  title: string
  body: string
  at: string
  unread?: boolean
}

const PARENT_NOTES: Note[] = [
  { child: 'Anna Carter', title: 'Marked late in Grade 5 A', body: 'Anna came in at 10:05 AM. Laura Patterson marked it.', at: at('10:05'), unread: true },
  { child: 'Ethan Carter', title: 'Winter term exams begin Friday', body: 'Grade 8 starts with English at 1:00 PM in Room 203. Bring the testing ticket.', at: at('06:30'), unread: true },
  { child: 'Ethan Carter', title: 'Got off Bus 2 at school', body: 'Ethan reached school at 8:56 AM.', at: at('08:56') },
  { title: 'School closed on Feb 19', body: 'Staff learning day. Buses don’t run that day.', at: at('15:00', '9') },
  { child: 'Ethan Carter', title: 'January tuition is 11 days late', body: '$4,500 for Ethan. Pay in Fees or at the office counter.', at: at('14:00', '9') },
  { title: 'Photo day moved to Feb 25', body: 'Class photos at 9:00 AM. Wear the full uniform.', at: at('13:00', '9') },
]

const STUDENT_NOTES: Note[] = [
  { title: 'Winter term exams begin Friday', body: 'Grade 9 starts with English at 10:00 AM in Room 205. Bring your testing ticket.', at: at('09:30'), unread: true },
  { title: 'Sports week sign-up closes Friday', body: 'Give your name to Richard Brennan at the sports room.', at: at('08:15'), unread: true },
  { title: 'School closed on Feb 19', body: 'Staff learning day. The girls’ residence stays open.', at: at('15:00', '9') },
]

export function sampleNotes(who: 'parent' | 'student') {
  return (who === 'parent' ? PARENT_NOTES : STUDENT_NOTES).map((n, i) => ({
    sendId: relatedId(SAMPLE.school.id, `e000000${i}`),
    category: 'school',
    title: n.title,
    body: n.body,
    deliveredAt: n.at,
    ...(n.unread ? {} : { readAt: n.at }),
    ...(n.child ? { studentId: studentNamed(n.child).id, studentFirstName: n.child.split(' ')[0] } : {}),
  }))
}
