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
        conversationId: relatedId(SAMPLE.school.id, `c0${t.key}`.replace('o', 'e').padEnd(8, '0').replace(/[^0-9a-f]/g, 'd')),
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
  category?: string
  child?: string
  title: string
  body: string
  at: string
  unread?: boolean
}

const PARENT_NOTES: Note[] = [
  { child: 'Anna Carter', title: 'Marked late in Grade 5 A', category: 'attendance', body: 'Anna came in at 10:05 AM. Laura Patterson marked it.', at: at('10:05'), unread: true },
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

/** The design's own staff numbers (its kit's STAFF), which the conversations below use. */
const DESIGN_STAFF: Record<number, string> = {
  1: 'Margaret Whitfield', 2: 'Daniel Okafor', 3: 'Claire Greene', 4: 'Ryan Doyle', 6: 'Paul Rivera', 8: 'Kevin Doyle', 9: 'Priscilla Nguyen', 10: 'Dominic Cooper', 11: 'Grace Holloway', 14: 'Nathan Lawson', 15: 'Diane Sherman', 21: 'Rebecca Sanders', 24: 'Jasmine Garcia',
}

/** The staff conversations the approved screen draws. */
const COLLEAGUES: Array<{ key: string; group?: string; members: number[]; from: number; last: string; at: string; unread?: Record<number, number>; lines?: Array<[number, string, string, number?]>; startedOn?: string; readByAll?: boolean }> = [
  { key: '01', group: 'Conferences · Feb 24', members: [14, 2, 8, 3, 6, 4], from: 14, last: 'I\'ll put the room list at the gate.', at: at('10:43'), unread: { 3: 2, 4: 3, 6: 1 }, lines: [[14, '10:05', 'Chairs go outside each room from 8:45 on Feb 24, two per room.'], [8, '10:09', 'The fee counter stays open until 4:00 PM so families can pay while they\'re here.'], [2, '10:12', 'Good. Teachers, please open your times by Thursday.'], [6, '10:15', '9 A\'s times are open. 11 of 18 families have booked so far.'], [14, '10:20', 'I\'ll put the room list at the gate.']] },
  { key: '02', group: 'Grade 11 teachers', members: [2, 3, 4, 10, 21, 24], from: 2, last: 'Booked. The office has it on the room list.', at: at('10:42'), unread: { 4: 1, 21: 4 }, lines: [[2, '09:40', 'Winter term scores for Grade 11 are due Friday, Feb 26, so report cards can go home before March.'], [4, '09:52', 'Science practical scores will be in by Tuesday.'], [3, '10:06', 'Unit test scores are in for 11 A, apart from two retests on Thursday.'], [10, '10:15', 'The computer lab is free on Thursday, period 3, if the retest needs a room.'], [3, '10:31', 'That works. Thursday, period 3, in the computer lab.'], [2, '10:42', 'Booked. The office has it on the room list.']] },
  { key: '03', group: 'Student care', members: [11, 9, 2, 6], from: 9, last: 'I\'ll look in on 8 B first thing tomorrow.', at: at('10:35'), unread: { 2: 2, 6: 2 }, lines: [[11, '10:12', 'Two Grade 8 students went home with a fever this morning. Their families collected them.'], [2, '10:20', 'Thanks. Is it the same class?'], [11, '10:26', 'Both from 8 B. I\'ll keep an eye on the rest of the class today.'], [9, '10:35', 'I\'ll look in on 8 B first thing tomorrow.']] },
  { key: '04', members: [15, 11], from: 11, last: 'She’s back in class. I’ll see her again at lunch.', at: at('09:24'), unread: { 15: 1 }, lines: [[15, '07:55', 'Sophia Webb had a headache last night and skipped breakfast. Can she see you before period 1?'], [11, '09:14', 'She came in at 9:05. No fever. I gave her water and something to eat.'], [11, '09:24', 'She’s back in class. I’ll see her again at lunch.']] },
  { key: '05', members: [1, 2], from: 1, last: 'Good. I\'ll sign her leave this morning.', at: at('09:58'), startedOn: at('16:00', '9'), readByAll: true, lines: [[2, '09:41', 'Angelina is away Friday, Feb 12 and Tuesday, Feb 16. Bella can cover her classes on Friday, periods 2 and 4.'], [1, '09:49', 'Who takes Tuesday, period 3?'], [2, '09:53', 'Kyle Lindgren. He teaches 7 A right after, on the same floor.', 2], [1, '09:58', 'Good. I\'ll sign her leave this morning.']] },
  { key: '06', group: 'Exam committee', members: [1, 2, 3, 4, 9], from: 4, last: 'Hall B seating is up on the notice board.', at: at('15:00', '9'), unread: { 1: 1 } },
  { key: '07', members: [3, 6], from: 6, last: 'Yes, I can take your period 4 on Thursday.', at: at('14:00', '9') },
  { key: '08', members: [8, 1], from: 8, last: 'Bus 2 fuel for January came to $1,840.', at: at('15:00', '8') },
  { key: '09', members: [11, 9], from: 9, last: 'Thanks for this morning.', at: at('14:00', '8') },
  { key: '10', members: [14, 8], from: 14, last: 'Receipt book 14 is finished; 15 is in the drawer.', at: at('15:00', '8') },
  { key: '11', members: [11, 2], from: 2, last: 'The first-aid boxes are restocked.', at: at('14:00', '8') },
  { key: '12', members: [8, 2], from: 8, last: 'Payroll for January is ready to sign.', at: at('15:00', '6') },
]

/** Claire Greene's families: guardians of her homeroom, each writing about one child. */
const FAMILIES: Array<[key: string, guardian: string, child: string, last: string, when: string, unread: number]> = [
  ['1', 'Brenda Cooper', 'Penelope', 'Penelope will be back for PE on Monday, after her knee check.', at('10:22'), 1],
  ['0', 'Rebecca Myers', 'Simon', 'Thank you, he will be there.', at('09:41'), 0],
  ['5', 'Michelle Wright', 'Owen', 'Photo', at('15:00', '9'), 0],
  ['2', 'Christopher Gordon', 'Olivia', 'Yes, I’ll seat her in the front row on Friday.', at('14:00', '9'), 0],
  ['3', 'Michael Morris', 'Zoe', 'Thanks, Zoe has the museum form now.', at('15:00', '8'), 0],
  ['4', 'Stephanie Russell', 'Damian', 'Damian will be at the conferences with me on Feb 24.', at('15:00', '8'), 0],
]

function familyTalks(me: ConversationPartyDto) {
  return FAMILIES.map(([key, guardian, child, last, when, unread]) => {
    const family = { kind: 'guardian' as const, id: relatedId(SAMPLE.school.id, `9000000${key}`) }
    const lines: Array<[boolean, string, string]> =
      key === '1'
        ? [
            [false, at('08:02'), 'Penelope hurt her knee at practice. She will miss PE this week.'],
            [true, at('08:20'), 'Thanks for telling me. I’ll let Richard know, and she can read in the library during PE.'],
            [false, when, last],
          ]
        : [[false, when, last]]
    const items = lines.map(([mine, sentAt, text], i) => ({ seq: i + 1, sender: mine ? me : family, text, sentAt }))
    return {
      conversation: {
        conversationId: relatedId(SAMPLE.school.id, `c000001${key}`),
        schoolId: SAMPLE.school.id,
        kind: 'direct' as const,
        members: [{ party: me }, { party: family, label: guardian }],
        studentId: SAMPLE.students.find((s) => s.firstName === child && s.lastName === guardian.split(' ')[1])!.id,
        lastSeq: items.length,
        lastMessageAt: when,
        lastMessagePreview: last,
        unread,
        createdAt: items[0]!.sentAt,
      },
      messages: { items, reads: [] },
    }
  })
}

/** Families writing to the school office, one child each, as the office inbox draws them. */
const OFFICE_TALKS: Array<{ key: string; guardian: string; child: string; unread: number; when: string; lines: Array<['family' | number, string, string]> }> = [
  { key: '1', guardian: 'Sarah Carter', child: 'Anna', unread: 1, when: at('10:41'), lines: [['family', at('09:52'), 'Anna has a dentist appointment on Friday at 11:00 AM. Can she leave at the end of period 2? Her father will collect her.'], [14, at('10:06'), 'Yes. Her father signs her out at the office counter at 10:50 AM. Laura Patterson knows she is leaving early.'], ['family', at('10:41'), 'Does she need a note from the dentist?']] },
  { key: '2', guardian: 'Kevin West', child: 'Aiden', unread: 1, when: at('10:31'), lines: [['family', at('10:31'), 'Aiden lost his bus pass. Can he get a new one?']] },
  { key: '3', guardian: 'Angela Thomas', child: 'Maya', unread: 0, when: at('14:40', '9'), lines: [['family', at('14:14', '9'), 'Is the school open on Feb 19?'], [2, at('14:40', '9'), 'No, it is closed for staff learning day. Buses don’t run that day.']] },
  { key: '4', guardian: 'Harold Bennett', child: 'Ryan', unread: 0, when: at('16:05', '8'), lines: [['family', at('15:58', '8'), 'Can I get a copy of the January fee receipt?'], [14, at('16:05', '8'), 'It’s in Fees in the app, under January.']] },
  { key: '5', guardian: 'Christopher Edwards', child: 'Marcus', unread: 0, when: at('15:52', '8'), lines: [['family', at('15:30', '8'), 'Marcus left his lunch box in the Grade 2 room.'], [14, at('15:52', '8'), 'Found it. It’s at the office counter.']] },
]

/** The office's shared inbox: what office staff and the school's leaders read and answer. */
export function sampleOfficeTalks() {
  const writer = (n: number) => ({ kind: 'staff' as const, id: SAMPLE.staff.find((s) => name(s) === DESIGN_STAFF[n])!.id })
  return OFFICE_TALKS.map(({ key, guardian, child, unread, when, lines }) => {
    const family = { kind: 'guardian' as const, id: relatedId(SAMPLE.school.id, `9100000${key}`) }
    const items = lines.map(([from, sentAt, text], i) => ({ seq: i + 1, sender: from === 'family' ? family : office.party, ...(from === 'family' ? {} : { sentBy: writer(from) }), text, sentAt }))
    return {
      conversation: {
        conversationId: relatedId(SAMPLE.school.id, `c000002${key}`),
        schoolId: SAMPLE.school.id,
        kind: 'direct' as const,
        members: [office, { party: family, label: guardian }],
        studentId: SAMPLE.students.find((s) => s.firstName === child && s.lastName === guardian.split(' ')[1])!.id,
        lastSeq: items.length,
        lastMessageAt: when,
        lastMessagePreview: items[items.length - 1]!.text,
        unread,
        createdAt: items[0]!.sentAt,
      },
      messages: { items, reads: [] },
    }
  })
}

/** One staff member's conversations, by their own staff record. */
export function sampleStaffTalks(me: { staffId: string }) {
  const staffAt = (n: number) => SAMPLE.staff.find((s) => name(s) === DESIGN_STAFF[n])!
  const mine = Number(Object.keys(DESIGN_STAFF).find((n) => staffAt(Number(n)).id === me.staffId) ?? 0)
  const partyOf = (n: number): ConversationPartyDto => ({ kind: 'staff', id: staffAt(n).id })
  const families = mine === 3 ? familyTalks(partyOf(3)) : []
  return [...families, ...COLLEAGUES.filter((c) => c.members.includes(mine)).map((c) => {
    const lines = c.lines ?? [[c.from, '', c.last] as [number, string, string, number?]]
    const items = lines.map(([n, time, text, replyToSeq], i) => ({ seq: i + 1, sender: partyOf(n), text, sentAt: time ? at(time) : c.at, ...(replyToSeq ? { replyToSeq } : {}) }))
    const unread = c.unread?.[mine] ?? 0
    return {
      conversation: {
        conversationId: relatedId(SAMPLE.school.id, `c00000${c.key}`),
        schoolId: SAMPLE.school.id,
        kind: c.group ? ('group' as const) : ('direct' as const),
        ...(c.group ? { title: c.group } : {}),
        members: c.members.map((n) => ({ party: partyOf(n), label: name(staffAt(n)) })),
        lastSeq: items.length,
        lastMessageAt: c.at,
        lastMessagePreview: c.last,
        unread,
        createdAt: c.startedOn ?? items[0]!.sentAt,
      },
      messages: { items, reads: c.readByAll ? c.members.map((n) => ({ party: partyOf(n), lastReadSeq: items.length })) : [] },
    }
  })]
}

const TEACHER_NOTES: Note[] = [
  { title: 'No note yet for Simon Myers', body: 'Absent from 8 B today, and the family hasn’t written.', at: at('10:10'), unread: true },
  { title: 'Unit test 2 scores close today at 4:00 PM', body: '10 A Science: 6 of 18 entered.', at: at('08:00'), unread: true },
  { title: 'School closed on Feb 19', body: 'Staff learning day. No classes, no buses.', at: at('15:00', '9') },
]

const STAFF_NOTES: Note[] = [
  { title: 'Staff meeting on Friday at 3:00 PM', body: 'In the hall. Winter term exam duties.', at: at('09:30'), unread: true },
  { title: 'School closed on Feb 19', body: 'Staff learning day. The office is closed too.', at: at('15:00', '9') },
]

export function sampleNotes(who: 'parent' | 'student' | 'teacher' | 'staff') {
  return (who === 'parent' ? PARENT_NOTES : who === 'student' ? STUDENT_NOTES : who === 'staff' ? STAFF_NOTES : TEACHER_NOTES).map((n, i) => ({
    sendId: relatedId(SAMPLE.school.id, `e000000${i}`),
    category: n.category ?? 'school',
    title: n.title,
    body: n.body,
    deliveredAt: n.at,
    ...(n.unread ? {} : { readAt: n.at }),
    ...(n.child ? { studentId: studentNamed(n.child).id, studentFirstName: n.child.split(' ')[0] } : {}),
  }))
}

/** The notices the approved "Reading a notice" screen draws, one list per reader. */
export function sampleNotices(reader: 'parent' | 'student' | 'teacher') {
  const notice = (id: string, title: string, body: string, audience: 'school' | 'staff' | 'families', time: string, day: string, more: { requiresAck?: boolean; readAt?: string } = {}) => ({
    noticeId: relatedId(SAMPLE.school.id, `e${['admit', 'bus', 'closed', 'meet', 'photo'].indexOf(id).toString().padStart(7, '0')}`),
    schoolId: SAMPLE.school.id,
    title,
    body,
    audience,
    status: 'published' as const,
    requiresAck: false,
    createdBy: SAMPLE.staff[0]!.id,
    createdAt: at(time, day),
    updatedAt: at(time, day),
    version: 1,
    ...more,
  })
  const closed = notice('closed', 'School closed on Feb 19', 'Staff learning day. Buses don’t run that day.', 'school', '09:00', '9', { readAt: at('12:00', '9') })
  const photo = notice('photo', 'Photo day moved to Feb 25', 'Class photos at 9:00 AM. Wear the full uniform.', 'school', '08:00', '9', { readAt: at('12:00', '9') })
  const bus = notice('bus', 'Bus 2 leaves 15 minutes early on Friday', 'Because of the road work at Cedar, Bus 2 leaves school at 3:50 PM on Friday, Feb 12 instead of 4:05 PM. Please be at your stop 15 minutes early. Tuesday’s times are as usual.', 'families', '07:00', '10', { requiresAck: true })
  if (reader === 'parent') return [bus, closed, photo]
  if (reader === 'student') {
    return [notice('admit', 'Testing tickets are ready', 'Collect your testing ticket from your homeroom teacher on Thursday, Feb 11. Bring it to every exam from Friday.', 'families', '09:30', '10', { requiresAck: true }), closed, photo]
  }
  return [notice('meet', 'Staff meeting on Friday at 3:00 PM', 'In the hall. Winter term exam duties and the proctoring roster.', 'staff', '08:30', '10', { requiresAck: true }), bus, closed, photo]
}

/** The conversations the approved Supervised screen draws: a teacher with a family or a student. */
const SUPERVISED: Array<{ key: string; teacher: string; other: string; child?: string; lines: Array<[fromTeacher: boolean, sentAt: string, text: string]>}> = [
  { key: '1', teacher: 'Claire Greene', other: 'Brenda Cooper', child: 'Penelope Cooper', lines: [[false, at('08:02'), 'Penelope hurt her knee at practice. She will miss PE this week.'], [true, at('08:20'), 'Thanks for telling me. I’ll let Richard know, and she can read in the library during PE.'], [false, at('10:22'), 'Penelope will be back for PE on Monday, after her knee check.']] },
  { key: '2', teacher: 'Paul Rivera', other: 'Katherine Miller', lines: [[true, at('09:48'), 'Bring your signed trip form to Room 205 by Friday.']] },
  { key: '7', teacher: 'Claire Greene', other: 'Rebecca Myers', child: 'Simon Myers', lines: [[false, at('08:52'), 'Simon had a fever on Monday, so he missed the math retest. Here is the doctor’s note.'], [true, at('09:30'), 'Thank you. He can sit it on Thursday, period 3, in the computer lab. The plan is attached.'], [false, at('09:41'), 'Thank you, he will be there.']] },
  { key: '3', teacher: 'Paul Rivera', other: 'Sarah Carter', child: 'Ethan Carter', lines: [[true, at('08:40'), 'Grade 8 goes to the science museum on Friday, Mar 5. The form is attached; please sign it and send it back by Monday, Mar 1.'], [false, at('09:02'), 'Thank you. I’ll send it back signed tonight.'], [true, at('09:05'), 'Here is where the bus stops at the gate on the morning of the trip.']] },
  { key: '4', teacher: 'Claire Greene', other: 'Christopher Gordon', child: 'Olivia Gordon', lines: [[false, at('16:12', '9'), 'Can Olivia sit near the front for the English exam? She left her glasses at her grandmother’s.'], [true, at('16:30', '9'), 'Yes, I’ll seat her in the front row on Friday.']] },
  { key: '5', teacher: 'Laura Patterson', other: 'Sarah Carter', child: 'Anna Carter', lines: [[true, at('15:05', '8'), 'Anna left her reading book in the Spanish room.'], [false, at('15:40', '8'), 'She has her reading book back now.']] },
  { key: '6', teacher: 'Claire Greene', other: 'Michael Morris', child: 'Zoe Morris', lines: [[true, at('11:20', '8'), 'Zoe’s museum form is in her folder.'], [false, at('15:10', '8'), 'Thanks, Zoe has the museum form now.']] },
]

export function sampleSupervised() {
  return SUPERVISED.map((c) => {
    const staff = teacher(c.teacher)
    const family = { party: { kind: c.child ? ('guardian' as const) : ('student' as const), id: relatedId(SAMPLE.school.id, `9100000${c.key}`) }, label: c.other }
    const items = c.lines.map(([fromTeacher, sentAt, text], i) => ({ seq: i + 1, sender: fromTeacher ? staff.party : family.party, text, sentAt }))
    const last = items[items.length - 1]!
    return {
      conversation: {
        conversationId: relatedId(SAMPLE.school.id, `c000002${c.key}`),
        schoolId: SAMPLE.school.id,
        kind: 'direct' as const,
        members: [staff, family],
        ...(c.child ? { studentId: studentNamed(c.child).id } : {}),
        lastSeq: items.length,
        lastMessageAt: last.sentAt,
        // The server sends none on this list: a list read leaves no audit row, so it shows none of a child's words.
        lastMessagePreview: '',
        unread: 0,
        createdAt: items[0]!.sentAt,
      },
      messages: { items, reads: [] },
    }
  })
}
