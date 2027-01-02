/**
 * What five approved screens (design 2.0.2) draw of Alder Ridge that the design's data file does not
 * carry: Students, Classes, Take attendance, Staff and Today on Wednesday, February 10, 2027 at
 * 10:48 AM. It is the one place for these figures, so no page keeps its own copy. When the data file
 * gains one, take it from there and delete it here.
 *
 * People are named as the data file names them; `index.ts` and `day.ts` turn them into records.
 * Where two screens disagree about one fact, the note beside it says which screen is followed.
 */

/** Students: the list draws one student from each class of Grades 7 to 11 in turn, in this order. */
export const LIST_CLASS_ORDER = ['8B', '8A', '9A', '10B', '7A', '11A', '10A', '9B', '11B', '7B', '9C', '10C', '8C'] as const
/** The first rows follow that order, then come these, then everyone else. */
export const LIST_FIRST = 24
export const LIST_NEXT = ['Maya Thomas', 'Leo O’Brien', 'Isabella Russell', 'Caleb Young', 'Aiden West', 'Harper Morgan', 'Julian Snyder'] as const

/** Winter term attendance, percent, by place in the list; the rest of the school repeats it without the low one. */
export const LIST_RATES = [96, 92, 88, 99, 74, 95, 91, 83, 100, 97] as const
export const LOW_RATE = 74
/** The leaders' own figures for the students above. Clara White is the sixth of "Absent 5+ days 6": the screen draws five. */
export const NAMED_RATES: Record<string, number> = {
  'Maya Thomas': 88, 'Leo O’Brien': 92, 'Isabella Russell': 74, 'Caleb Young': 74, 'Aiden West': 95, 'Harper Morgan': 74, 'Julian Snyder': 88, 'Clara White': 74,
}
/**
 * Days marked and days in, this term, for each percent. The term has had 42 school days. Only the low
 * figure is five days or more away.
 */
export const DAYS_FOR_RATE: Record<number, { recordedDays: number; presentDays: number }> = {
  100: { recordedDays: 42, presentDays: 42 },
  99: { recordedDays: 42, presentDays: 41.5 },
  97: { recordedDays: 38, presentDays: 37 },
  96: { recordedDays: 42, presentDays: 40.5 },
  95: { recordedDays: 42, presentDays: 40 },
  92: { recordedDays: 42, presentDays: 38.5 },
  91: { recordedDays: 40, presentDays: 36.5 },
  88: { recordedDays: 38, presentDays: 33.5 },
  83: { recordedDays: 27, presentDays: 22.5 },
  74: { recordedDays: 42, presentDays: 31 },
}

/** Needs review 4: no parent's phone on record. The screen still draws a masked number for the two it shows. */
export const NO_PARENT_PHONE = ['Grace Sullivan', 'Aurora Adams', 'Leah Richardson', 'Ruby Snyder'] as const
/** Left 3. All 438 counts them too, as the screen does. */
export const LEFT_ON: Record<string, string> = { 'Jack Adams': '2026-12-18', 'Katherine Miller': '2027-01-08', 'Adrian Powell': '2027-01-29' }
/** New 62: who joined after the first day; the other new students joined on it. */
export const JOINED_ON: Record<string, string> = { 'Leo O’Brien': '2026-09-08', 'Caleb Young': '2026-10-19', 'Aiden West': '2027-01-04', 'Harper Morgan': '2027-02-01' }

/** To fix 3: a second record of the same child, which the leaders see beside the one they keep. */
export const SECOND_RECORDS = [
  { of: 'Penelope Cooper', firstName: 'Penelope', lastName: 'Cooper', studentNumber: 'ID 2027-0031', classKey: '8B', added: '2027-02-03', confidence: 'high', reasonCodes: ['name_dob_exact', 'guardian_phone'] },
  { of: 'Nina Turner', firstName: 'Nina', lastName: 'Turner', studentNumber: 'ID 2027-0034', classKey: '10C', added: '2027-02-03', confidence: 'high', reasonCodes: ['name_dob_exact'] },
  { of: 'Leo O’Brien', firstName: 'Leo', lastName: 'Obrien', studentNumber: 'ID 2027-0040', classKey: '6B', added: '2027-02-08', confidence: 'medium', reasonCodes: ['name_dob_similar', 'guardian_phone'] },
] as const

/**
 * A teacher's Students (Claire Greene): 52 students in three classes, one from each in turn, each
 * class with the figures above from the top and its sixth student to review. The leaders' screen
 * gives some of the same children another percent.
 */
export const TEACHER_LIST_CLASSES = ['8B', '10A', '8A'] as const
export const TEACHER_REVIEW_PLACE = 5

/** Classes: places for 20 up to Grade 8 and 22 above. */
export const seatsIn = (gradeLevel: string) => (Number(gradeLevel) >= 9 ? 22 : 20)
/** Present today, late included; no figure is a class whose teacher has not taken attendance. */
export const PRESENT_TODAY: Record<string, number | null> = {
  K: 15, '1': 15, '2': 16, '3A': 15, '3B': 15, '4A': 16, '4B': 15, '5A': 16, '5B': 16, '6A': 17, '6B': 17, '7A': null, '7B': 17, '8A': 17, '8B': 15, '8C': 16,
  '9A': 17, '9B': null, '9C': 16, '10A': 18, '10B': 16, '10C': 17, '11A': 17, '11B': 18, '12A': 17, '12B': 16,
}
/** To fix 2: a class with no homeroom teacher (the data file and Staff give Rebecca Sanders 12 B), and a student enrolled in another grade. */
export const NO_HOMEROOM_TEACHER = '12B'
export const ENROLLED_IN_ANOTHER_GRADE = { student: 'Abigail Snyder', classKey: '9B', enrolledGrade: '10' } as const

/** Take attendance: Grade 8 B as its teacher saved it at 9:41 AM. Zoe Morris has no mark: her mother asked for sick leave. The capture taps her here, then absent, as drawn. */
export const HOMEROOM_ROLL = { classKey: '8B', late: { 'Owen Wright': '09:36' }, absent: ['Simon Myers'], noMark: ['Zoe Morris'], savedAt: '09:41' } as const
/** Grade 8 B's register on the three school days before today, as the classroom stream draws them. */
export const EARLIER_ROLLS = [
  { date: '2027-02-05', absent: ['Simon Myers', 'Damian Russell'], savedAt: '09:35' },
  { date: '2027-02-08', absent: [] as string[], savedAt: '09:41' },
  { date: '2027-02-09', absent: ['Simon Myers'], savedAt: '09:36' },
]
/**
 * Claire Greene's two periods marked by 10:48 AM. Grade 8 B's is Today's "2 are absent and 1 came in late";
 * Grade 10 A's is Today's "17 of 18 in", saved at a time no screen draws.
 */
export const PERIOD_MARKS = [
  { classKey: '8B', subject: 'Math', savedAt: '09:41', late: { 'Owen Wright': '09:36' } as Record<string, string>, absent: ['Simon Myers', 'Zoe Morris'] },
  { classKey: '10A', subject: 'Math', savedAt: '10:20', late: {} as Record<string, string>, absent: ['Isaac Lawson'] },
]
/** What a teacher planned for today's periods, where Today draws it. */
export const PLANNED_TODAY = [
  { classKey: '9B', subject: 'Math', title: 'Chapter 6, ratios' },
  { classKey: '11A', subject: 'Math', title: 'Tests back' },
]
/** The section attendance opens on for a period: Math in 9 B, Period 3. */
export const PERIOD_ROLL = { classKey: '9B', subject: 'Math' } as const

type SubjectArea = 'mathematics' | 'science' | 'world_languages' | 'arts' | 'social_studies' | 'technology' | 'english_language_arts' | 'physical_education'
interface DrawnLesson { classKey: string; subject: string; area: SubjectArea; teacher: string; room?: string; /** Weekday (1 = Monday) and period. */ meets: ReadonlyArray<readonly [day: number, period: number]> }
const daily = (period: number) => [1, 2, 3, 4, 5].map((day) => [day, period] as const)
/** The subject classes the Staff, Classes and Today screens name. A class not named here has only its homeroom. */
export const LESSONS: readonly DrawnLesson[] = [
  { classKey: '8B', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: [...daily(1), [2, 4], [4, 4]] },
  { classKey: '10A', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: daily(2) },
  { classKey: '9B', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: daily(3) },
  { classKey: '11A', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: daily(5) },
  { classKey: '8A', subject: 'Science', area: 'science', teacher: 'Claire Greene', meets: daily(7) },
  { classKey: '10A', subject: 'Science', area: 'science', teacher: 'Claire Greene', meets: [[2, 6], [4, 6]] },
  { classKey: '11B', subject: 'Science', area: 'science', teacher: 'Ryan Doyle', meets: [[1, 2], [3, 2], [5, 2]] },
  { classKey: '8A', subject: 'History', area: 'social_studies', teacher: 'Paul Rivera', meets: daily(4) },
  { classKey: '8B', subject: 'History', area: 'social_studies', teacher: 'Paul Rivera', meets: daily(2) },
  // With Math and History above, 8 B's week is full, and Wednesday runs as its class page draws it.
  { classKey: '8B', subject: 'Spanish', area: 'world_languages', teacher: 'Brenda Shepherd', meets: [[1, 3], [2, 3], [3, 3], [4, 5], [4, 8], [5, 4]] },
  { classKey: '8B', subject: 'Science', area: 'science', teacher: 'Walter Lawson', meets: [[1, 4], [2, 6], [3, 4], [4, 3], [5, 3], [5, 5]] },
  { classKey: '8B', subject: 'English', area: 'english_language_arts', teacher: 'Angelina Turner', meets: [[1, 5], [2, 5], [2, 8], [3, 5], [4, 6], [5, 6]] },
  { classKey: '8B', subject: 'Health', area: 'physical_education', teacher: 'Richard Brennan', meets: [[1, 6], [2, 7], [3, 6]] },
  { classKey: '8B', subject: 'Computing', area: 'technology', teacher: 'Dominic Cooper', meets: [[1, 7], [3, 7], [4, 7], [5, 7]] },
  { classKey: '8B', subject: 'Art', area: 'arts', teacher: 'Paige Lawson', meets: [[1, 8], [3, 8], [5, 8]] },
  { classKey: '5A', subject: 'Spanish', area: 'world_languages', teacher: 'Allison Porter', meets: daily(1) },
  { classKey: '12A', subject: 'Computing', area: 'technology', teacher: 'Dominic Cooper', meets: daily(6) },
  { classKey: '7A', subject: 'Music', area: 'arts', teacher: 'Kyle Lindgren', meets: daily(8) },
  { classKey: '12B', subject: 'Science', area: 'science', teacher: 'Rebecca Sanders', meets: daily(4) },
  { classKey: '6A', subject: 'Art', area: 'arts', teacher: 'Paige Lawson', meets: [[3, 2]] },
]
/** The signed-in student's own day, period by period, as their Today draws it (the class timetable above holds only the lessons staff screens name). */
export const STUDENT_DAY = [
  { subject: 'Math', teacher: 'Claire Greene', room: 'Room 203' },
  { subject: 'History', teacher: 'Paul Rivera', room: 'Room 205' },
  { subject: 'Spanish', teacher: 'Brenda Shepherd', room: 'Room 207' },
  { subject: 'Science', teacher: 'Walter Lawson', room: 'Science lab' },
  { subject: 'English', teacher: 'Angelina Turner', room: 'Room 203' },
  { subject: 'Computing', teacher: 'Dominic Cooper', room: 'Room 203' },
  { subject: 'Music', teacher: 'Kyle Lindgren', room: 'Room 203' },
  { subject: 'Art', teacher: 'Paige Lawson', room: 'Room 203' },
] as const
/** Today's covers, as Today and Staff draw them. */
export const COVERS = [
  { classKey: '5A', subject: 'Spanish', period: 1, away: 'Allison Porter', by: 'Kyle Lindgren' },
  { classKey: '10A', subject: 'Science', period: 1, away: 'Ryan Doyle', by: 'Paige Young' },
  { classKey: '11B', subject: 'Spanish', period: 1, away: 'Jasmine Garcia', by: 'Angelina Turner' },
  { classKey: '11B', subject: 'Science', period: 2, away: 'Ryan Doyle', by: 'Walter Lawson' },
  // Paige Lawson isn't in yet: 8 B's class page draws who takes its Art.
  { classKey: '8B', subject: 'Art', period: 8, away: 'Paige Lawson', by: 'Kyle Lindgren' },
] as const

type Seen = 'now' | 'never' | 'noTime' | { minutes: number } | { today: string } | { yesterday: string }
interface DrawnStaff { name: string; job: string; department: string; since: number; seen: Seen; /** Drawn for three people only. */ phone?: string }
const person = (name: string, job: string, department: string, since: number, seen: Seen, phone?: string): DrawnStaff => ({ name, job, department, since, seen, ...(phone && { phone: `(970) 555-${phone}` }) })
/** A title only Search draws, on a person the staff list has no row for. */
export const DRAWN_TITLE: Record<string, string> = { 'Bethany Shaw': 'Kindergarten teacher' }
/** Staff: the list in its drawn order. 'never' has no login yet (Can't sign in 2); 'noTime' has one and has not used it. */
export const STAFF_LIST: readonly DrawnStaff[] = [
  person('Margaret Whitfield', 'Principal', 'Leadership', 2014, 'now', '0114'),
  person('Daniel Okafor', 'Vice principal', 'Leadership', 2017, 'now', '0102'),
  person('Claire Greene', 'Teacher · Math', 'Upper School', 2019, 'now', '0118'),
  person('Ryan Doyle', 'Teacher · Science', 'Upper School', 2021, { yesterday: '16:15' }),
  person('Angelina Turner', 'Teacher · English', 'Lower School', 2022, { minutes: 12 }),
  person('Paul Rivera', 'Teacher · History', 'Middle School', 2018, { minutes: 34 }),
  person('Allison Porter', 'Teacher · Spanish', 'Lower School', 2023, { yesterday: '18:15' }),
  person('Kevin Doyle', 'Accountant', 'Office', 2015, 'now'),
  person('Priscilla Nguyen', 'Counselor', 'Student care', 2024, { today: '08:10' }),
  person('Dominic Cooper', 'Teacher · Computer', 'Upper School', 2025, 'now'),
  person('Grace Holloway', 'School nurse', 'Student care', 2023, { minutes: 60 }),
  person('Richard Brennan', 'Teacher · Health and PE', 'Middle School', 2016, 'now'),
  person('Sabrina Morales', 'Librarian', 'Library', 2022, { minutes: 3 }),
  person('Nathan Lawson', 'Office assistant', 'Office', 2024, { today: '08:38' }),
  person('Diane Sherman', 'Residence head · Girls', 'Residence', 2020, { yesterday: '21:42' }),
  person('Robert Turner', 'Driver · Bus 2', 'Transport', 2021, 'noTime'),
  person('Paige Young', 'Teacher · Math', 'Middle School', 2025, 'now'),
  person('Stanley Chavez', 'Residence head · Boys', 'Residence', 2022, { today: '06:20' }),
  person('Laura Brooks', 'Teacher · Early childhood', 'Early childhood', 2017, { minutes: 21 }),
  person('Gary Patterson', 'Driver · Bus 1', 'Transport', 2019, 'noTime'),
  person('Rebecca Sanders', 'Teacher · Science', 'Upper School', 2026, 'never'),
  person('Walter Dawson', 'Bus aide · Bus 2', 'Transport', 2023, 'never'),
  person('Kyle Lindgren', 'Teacher · Music', 'Lower School', 2020, 'now'),
  person('Karen Turner', 'Caretaker · Butterfly room', 'Student care', 2024, { minutes: 65 }),
  person('Grace Rivera', 'Teacher · Grade 1', 'Early childhood', 2023, { minutes: 66 }),
  person('Mary Bennett', 'Bus aide · Bus 1', 'Transport', 2024, { minutes: 67 }),
  person('Jasmine Garcia', 'Teacher · Spanish', 'Upper School', 2024, { yesterday: '20:50' }),
]
/** Not in yet, and last on EdForge yesterday. */
export const NOT_IN_YET = person('Paige Lawson', 'Teacher · Art', 'Lower School', 2022, { yesterday: '16:10' })
/** Late today: the time they were marked in. */
export const STAFF_LATE: Record<string, string> = { 'Dominic Cooper': '09:20' }

interface DrawnProfile {
  gender: 'female' | 'male'
  /** The mobile's last four, where the Staff list draws none. */
  phone?: string
  home: string
  emergency: { name: string; relationship: string; phone: string }
  /** Marked in today at. */
  checkIn: string
  /** The papers kept as credentials: name, kind, issued, runs out. */
  papers?: Array<[string, 'license' | 'degree', string, string?]>
  /** Leave this school year, approved: the kind, from, to, school days. */
  leave: Array<[string, string, string, number]>
}
/** The four people the Staff profile opens (people-staff-staff-profile, 2.0.2), as it draws them. */
export const PROFILES: Record<string, DrawnProfile> = {
  'Claire Greene': {
    gender: 'female', home: '18 Meadow Lane, Ridgeton', emergency: { name: 'Christian Anderson', relationship: 'Husband', phone: '(970) 555-0130' }, checkIn: '08:35',
    papers: [['Teaching license', 'license', '2022-03-23', '2027-03-23'], ['Bachelor’s degree', 'degree', '2014-05-17']],
    leave: [['Annual', '2026-12-14', '2026-12-17', 4], ['Personal', '2027-02-02', '2027-02-04', 3], ['Annual', '2027-03-23', '2027-03-25', 3]],
  },
  'Nathan Lawson': {
    gender: 'male', phone: '0144', home: '4 Elm Court, Ridgeton', emergency: { name: 'Linda Lawson', relationship: 'Mother', phone: '(970) 555-0149' }, checkIn: '08:38',
    leave: [['Personal', '2027-01-19', '2027-01-19', 1]],
  },
  'Grace Holloway': {
    gender: 'female', phone: '0162', home: '9 Pine Hollow Road, Ridgeton', emergency: { name: 'Mark Holloway', relationship: 'Husband', phone: '(970) 555-0167' }, checkIn: '07:50',
    leave: [['Annual', '2026-12-21', '2026-12-23', 3]],
  },
  'Robert Turner': {
    gender: 'male', phone: '0175', home: '22 Quarry Road, Ridgeton', emergency: { name: 'Helen Turner', relationship: 'Wife', phone: '(970) 555-0171' }, checkIn: '08:56',
    papers: [['Driver’s license', 'license', '2023-02-23', '2027-02-23'], ['High school diploma', 'degree', '2004-06-04']],
    leave: [['Sick', '2027-01-26', '2027-01-26', 1]],
  },
}
/** The kind of each absence in the data file's words. The reason a person writes is never on the list. */
export const LEAVE_KIND: Record<string, 'sick' | 'professional_development' | 'personal' | 'annual' | 'maternity'> = {
  Sick: 'sick', 'Training in Ridgeton': 'professional_development', 'Personal, morning': 'personal', Personal: 'personal', Annual: 'annual', Training: 'professional_development', Maternity: 'maternity',
}
/** Approved leave later in the month, as the Leave place's month draws it. */
export const STAFF_LEAVE_AHEAD = [
  { name: 'Paige Young', type: 'Personal', from: '2027-02-16', to: '2027-02-17' },
  { name: 'Grace Holloway', type: 'Training', from: '2027-02-25', to: '2027-02-26' },
  { name: 'Priscilla Nguyen', type: 'Maternity', from: '2027-02-22', to: '2027-02-26' },
] as const
/** A person's own leave this year, as My leave draws it for every persona. The one asked today waits for the principal. */
export const OWN_LEAVE = [
  { type: 'Annual', from: '2026-12-14', to: '2026-12-17', asked: '2026-12-01', approved: '2026-12-02' },
  { type: 'Personal', from: '2027-02-02', to: '2027-02-04', asked: '2027-01-27', approved: '2027-01-28' },
  { type: 'Personal', from: '2027-02-18', to: '2027-02-18', asked: '2027-02-10' },
  { type: 'Annual', from: '2027-03-23', to: '2027-03-25', asked: '2027-01-25', approved: '2027-01-26' },
] as const

/** Today for the organization admin: money in this week, this morning's counter and the late invoices. The week's number of payments is not drawn. */
export const MONEY_TODAY = { week: { total: 273_200, payments: 96 }, morning: { total: 38_400, payments: 14 }, late: { count: 24, amount: 143_280 } } as const
/** When a parent asked, on the two student leave requests the Approvals panel writes a time on. */
export const STUDENT_LEAVE_ASKED: Record<string, string> = { 'Zoe Morris': '06:55', 'Brady Miller': '07:40' }
/** What waits for the principal in money, all proposed by Kevin Doyle. Nobody else decides money. */
export const MONEY_WAITING = [
  { kind: 'agreement', student: 'Alexandra Kowalski-Brennan', amount: 23_850, summary: '4 parts, Mar 1 to Jun 1' },
  { kind: 'agreement', student: 'Dylan Brooks', amount: 15_300, summary: '3 parts of $5,100 from Feb 26' },
  { kind: 'refund', student: 'Blake Bennett', amount: 1_140, summary: 'Bus fee paid twice' },
] as const
/** The reasons the approved queue draws, in the parent's words. The server gives them only to someone who may decide. */
export const STUDENT_LEAVE_REASON: Record<string, string> = {
  'Zoe Morris': 'Fever since last night. The doctor at the Mill Creek clinic says three days of rest.',
  'Olivia Gordon': 'Her aunt’s wedding in Denver. We leave on Monday evening and return on Wednesday.',
}
/** Student leave already approved, as the queue draws it under "Approved, coming up". */
export const STUDENT_LEAVE_APPROVED = [
  { name: 'Susanna Lindgren', type: 'Sick', from: '2027-02-10', to: '2027-02-11' },
  { name: 'Owen Wright', type: 'Travel', from: '2027-02-25', to: '2027-02-26' },
] as const
/** Whose leave Claire Greene's queue draws: her homeroom, which she decides, and a class she teaches. */
export const TEACHER_LEAVE_CLASSES = { decides: '8B', reads: '11A' } as const
export const STUDENT_LEAVE_KIND: Record<string, 'sick' | 'family' | 'travel'> = { Sick: 'sick', Family: 'family', Travel: 'travel' }

/**
 * Finance: the 24 late invoices of 14 students, by the months still unpaid. A bill goes out on the 10th and
 * is due on the 30th. The screens write these eight numbers; the other sixteen are made up, above 0500, a
 * range no screen uses.
 */
export const LATE_BILLS: ReadonlyArray<{ student: string; lines: Partial<Record<'Tuition' | 'Residence' | 'Transport fee', number>>; months: ReadonlyArray<'Nov' | 'Dec' | 'Jan'>; drawn?: Partial<Record<'Nov' | 'Dec' | 'Jan', string>> }> = [
  { student: 'Alexandra Kowalski-Brennan', lines: { Tuition: 5100, Residence: 2850 }, months: ['Nov', 'Dec', 'Jan'], drawn: { Nov: '0129' } },
  { student: 'Grace Sullivan', lines: { Tuition: 5100, Residence: 2850 }, months: ['Nov', 'Dec', 'Jan'], drawn: { Nov: '0118' } },
  { student: 'Dylan Brooks', lines: { Tuition: 5100 }, months: ['Nov', 'Dec', 'Jan'], drawn: { Nov: '0122' } },
  { student: 'Rosa Shepherd', lines: { Tuition: 5100, Residence: 2850 }, months: ['Dec', 'Jan'], drawn: { Dec: '0251' } },
  { student: 'Brady Miller', lines: { Tuition: 5100, 'Transport fee': 380 }, months: ['Dec', 'Jan'], drawn: { Dec: '0233' } },
  { student: 'Nina Turner', lines: { Tuition: 5100 }, months: ['Dec', 'Jan'], drawn: { Dec: '0240' } },
  { student: 'Seth Chavez', lines: { Tuition: 4500, 'Transport fee': 380 }, months: ['Dec', 'Jan'], drawn: { Dec: '0219' } },
  { student: 'Dylan Porter', lines: { Tuition: 5100 }, months: ['Jan'], drawn: { Jan: '0388' } },
  { student: 'Chloe Greene', lines: { Tuition: 5100 }, months: ['Jan'] },
  { student: 'Penelope Cooper', lines: { Tuition: 4500, 'Transport fee': 380 }, months: ['Jan'] },
  { student: 'Kyle Rivera', lines: { Tuition: 4500, 'Transport fee': 380 }, months: ['Jan'] },
  { student: 'Ethan Carter', lines: { Tuition: 4500 }, months: ['Jan'], drawn: { Jan: '0412' } },
  { student: 'Ryan Bennett', lines: { Tuition: 4500 }, months: ['Jan'] },
  { student: 'Summer Porter', lines: { Tuition: 4500 }, months: ['Jan'] },
]
/**
 * Payments: the counter this morning, latest first. Eight are drawn. The six without a screen only bring the
 * day to its drawn 14 payments, $38,400 and $6,250 in cash. The published gateways have no Apple Pay, so
 * the payments drawn with it read as a card here.
 */
export const COUNTER_TODAY: ReadonlyArray<{ student: string; amount: number; by: 'card' | 'apple_pay' | 'cash' | 'check' | 'bank'; at: string; drawn: boolean }> = [
  { student: 'Blake Bennett', amount: 5100, by: 'card', at: '10:41', drawn: true },
  { student: 'Amelia Adams', amount: 7950, by: 'apple_pay', at: '10:22', drawn: true },
  { student: 'James Hayes', amount: 4075, by: 'cash', at: '09:58', drawn: true },
  { student: 'Leo O’Brien', amount: 1000, by: 'card', at: '09:36', drawn: true },
  { student: 'Hazel Richardson', amount: 5100, by: 'check', at: '09:14', drawn: true },
  { student: 'Isaac Lewis', amount: 900, by: 'card', at: '08:52', drawn: true },
  { student: 'Ashley Greene', amount: 780, by: 'card', at: '08:31', drawn: true },
  { student: 'Philip Anderson', amount: 5100, by: 'bank', at: '08:12', drawn: true },
  { student: 'June Jordan', amount: 3600, by: 'card', at: '08:49', drawn: false },
  { student: 'Elijah Gordon', amount: 1870, by: 'check', at: '08:44', drawn: false },
  { student: 'Sophia Edwards', amount: 1795, by: 'cash', at: '08:40', drawn: false },
  { student: 'Maya Thomas', amount: 400, by: 'card', at: '08:27', drawn: false },
  { student: 'Caleb Young', amount: 380, by: 'cash', at: '08:20', drawn: false },
  { student: 'Harper Morgan', amount: 350, by: 'card', at: '08:15', drawn: false },
]
/** The latest receipt's number; the ones before it count down. */
export const LATEST_RECEIPT = 1214
/** The payments whose receipt hasn't gone to the parent yet: $13,050 of today's. */
export const RECEIPT_NOT_SENT = ['Blake Bennett', 'Amelia Adams'] as const
/** The payments before this month's last week that the all-payments and past-month pages are drawn with, the latest first. The sample school's own R-1131 and R-1177 sit among them. */
export const EARLIER_PAYMENTS: ReadonlyArray<{ student: string; amount: number; by: 'card' | 'apple_pay' | 'cash' | 'check' | 'bank'; day: string; receipt: string; voided?: boolean }> = [
  { student: 'Elijah Gordon', amount: 1500, by: 'bank', day: '2027-02-05', receipt: 'R-1181' },
  { student: 'Sophia Edwards', amount: 5100, by: 'check', day: '2027-02-02', receipt: 'R-1174' },
  { student: 'Isaac Lewis', amount: 4500, by: 'card', day: '2027-01-29', receipt: 'R-1159' },
  { student: 'Ashley Greene', amount: 4500, by: 'bank', day: '2027-01-28', receipt: 'R-1152' },
  { student: 'Philip Anderson', amount: 5100, by: 'apple_pay', day: '2027-01-28', receipt: 'R-1151' },
  { student: 'Leo O’Brien', amount: 4500, by: 'cash', day: '2027-01-27', receipt: 'R-1146', voided: true },
  { student: 'Hazel Richardson', amount: 5100, by: 'card', day: '2027-01-26', receipt: 'R-1139' },
  { student: 'Amelia Adams', amount: 4500, by: 'check', day: '2027-01-25', receipt: 'R-1133' },
]
/** February's payments taken back: $7,050 in all, each taken by Kevin Doyle. The time of day is not drawn. */
export const REVERSED_IN_FEBRUARY: ReadonlyArray<{ student: string; amount: number; by: 'apple_pay' | 'cash' | 'bank'; day: string; receipt: string; kind: 'voided' | 'refunded'; why: string }> = [
  { student: 'June Jordan', amount: 5100, by: 'cash', day: '2027-02-08', receipt: 'R-1188', kind: 'voided', why: 'Wrong student chosen, taken again on the right one' },
  { student: 'Elijah Gordon', amount: 1500, by: 'apple_pay', day: '2027-02-03', receipt: 'R-1177', kind: 'refunded', why: 'Enrollment fee paid twice' },
  { student: 'Sophia Edwards', amount: 450, by: 'bank', day: '2027-02-02', receipt: 'R-1166', kind: 'refunded', why: 'Paid for a field trip that was canceled' },
]
/** February as Payments writes it. The drawn week's money is more than the month's: they are two screens, each held as drawn. */
export const MONEY_IN_FEBRUARY = { total: 251_620, payments: 96 } as const
/** Payments at the drawn "big" school. How the $177,100 that isn't cash divides, and voids against refunds, is made up. */
export const MONEY_BIG = {
  today: { total: 211_500, payments: 77, byMethod: { cash: 34_400, stripe: 121_300, cheque: 27_600, bank_transfer: 28_200 } },
  month: { total: 1_385_720, payments: 529 },
  voided: { count: 4, amount: 15_300 },
  refunded: { count: 9, amount: 16_500 },
  waiting: 4,
} as const
/** Who said they would come in to pay today, drawn before the day's first payment. */
export const EXPECTED_TODAY = [
  { student: 'Chloe Greene', amount: 5100, words: 'answered the reminder: coming in today' },
  { student: 'Kyle Rivera', amount: 4880, words: 'said at drop-off they would pay after school' },
  { student: 'Summer Porter', amount: 4500, words: 'booked a time with the office, 2:30 PM' },
] as const

/**
 * The calendar's week, February 8 to 12, less the counselor's own appointments and staff leave. `staff`
 * marks what only staff see. `agenda` (edforge #2547) and `notSeen`, the parents told in the app who
 * haven't seen it (#2479), are proposed and answered only behind their switches.
 */
interface DrawnEvent { day: string; from: string; to: string; what: string; where: string; type?: 'school_program' | 'exam_window' | 'conference_day'; category?: 'academic' | 'assessment' | 'administrative' | 'community'; staff?: true; grades?: readonly string[]; expected?: number; run?: readonly string[]; agenda?: string; notSeen?: number }
export const WEEK_EVENTS: readonly DrawnEvent[] = [
  { day: '2027-02-08', from: '10:00', to: '10:45', what: 'Assembly: Black History Month', where: 'Auditorium', type: 'school_program', expected: 438, run: ['Margaret Whitfield'] },
  { day: '2027-02-08', from: '13:00', to: '14:00', what: 'Library week opens', where: 'Library', category: 'academic', run: ['Sabrina Morales'] },
  { day: '2027-02-08', from: '15:30', to: '16:15', what: 'Student council meets', where: 'Room 109', type: 'school_program', expected: 8, run: ['Paul Rivera'] },
  { day: '2027-02-09', from: '09:00', to: '09:45', what: 'Vision screening, Grades 3 and 4', where: 'Health room', grades: ['3', '4'], expected: 63, run: ['Grace Holloway'] },
  { day: '2027-02-09', from: '10:00', to: '10:30', what: 'Fire drill', where: 'Whole school' },
  { day: '2027-02-09', from: '10:15', to: '11:00', what: 'Bike safety talk, Grades 6 and 7', where: 'Gym', grades: ['6', '7'], expected: 69, category: 'community' },
  { day: '2027-02-09', from: '11:30', to: '12:15', what: 'February tuition check', where: 'Business office', staff: true, category: 'administrative', run: ['Kevin Doyle', 'Rachel Bennett'] },
  { day: '2027-02-09', from: '13:00', to: '14:00', what: 'Grade 11 science project check', where: 'Lab', grades: ['11'], expected: 36, category: 'academic', run: ['Susanna Rivera'] },
  { day: '2027-02-09', from: '15:15', to: '16:00', what: 'Grading review, Grade 10', where: 'Staff room', staff: true, expected: 6, category: 'assessment' },
  { day: '2027-02-10', from: '09:00', to: '09:30', what: 'Morning briefing', where: 'Staff room', staff: true, expected: 48, category: 'administrative' },
  { day: '2027-02-10', from: '11:00', to: '11:45', what: 'Library visit, Grade 3', where: 'Library', grades: ['3'], expected: 31, category: 'academic', run: ['Monica Jenkins'] },
  { day: '2027-02-10', from: '11:45', to: '12:15', what: 'Lunch duty', where: 'Dining hall', staff: true, category: 'administrative', run: ['Paul Rivera'] },
  { day: '2027-02-10', from: '14:45', to: '15:00', what: 'Grade 4 back from the science museum', where: 'Gate 2', type: 'school_program', grades: ['4'], expected: 32, notSeen: 3 },
  { day: '2027-02-10', from: '15:30', to: '16:10', what: 'Staff meeting', where: 'Staff room', staff: true, expected: 48, category: 'administrative', agenda: 'exams and cover' },
  { day: '2027-02-10', from: '16:00', to: '17:00', what: 'Soccer practice, under 14', where: 'Gym', type: 'school_program', expected: 22, run: ['Paul Rivera'] },
  { day: '2027-02-11', from: '09:00', to: '12:00', what: 'Science fair set-up', where: 'Lab and gym', grades: ['10'], category: 'academic', run: ['Walter Lawson'] },
  { day: '2027-02-11', from: '09:30', to: '11:30', what: 'Mock interviews, Grade 12', where: 'Rooms 303 and 304', grades: ['12'], expected: 34, category: 'academic' },
  { day: '2027-02-11', from: '12:15', to: '13:45', what: 'Hearing screening, Grade 9', where: 'Health room', grades: ['9'], expected: 52, run: ['Grace Holloway'] },
  { day: '2027-02-11', from: '13:00', to: '16:00', what: 'Parent-teacher meetings, Grades 8 to 12', where: 'Teachers’ rooms', type: 'conference_day', grades: ['8', '9', '10', '11', '12'], expected: 46 },
  { day: '2027-02-11', from: '15:00', to: '15:45', what: 'Admissions visit, 2 families', where: 'Front office', staff: true, category: 'administrative', run: ['Rachel Bennett'] },
  { day: '2027-02-11', from: '16:00', to: '16:30', what: 'Exams due from teachers', where: 'Exams office', staff: true, category: 'assessment' },
  { day: '2027-02-12', from: '09:15', to: '09:45', what: 'Proctors’ briefing', where: 'Exams office', staff: true, expected: 18, category: 'assessment' },
  { day: '2027-02-12', from: '10:00', to: '12:30', what: 'Exams, Grades 9 to 12', where: 'Their own classrooms', type: 'exam_window', grades: ['9', '10', '11', '12'], expected: 174 },
  { day: '2027-02-12', from: '13:00', to: '15:30', what: 'Exams, Grades 6 to 8', where: 'Their own classrooms', type: 'exam_window', grades: ['6', '7', '8'], expected: 119 },
  { day: '2027-02-12', from: '15:30', to: '16:15', what: 'Clubs: art, chess and coding', where: 'Rooms 3, 5 and the lab', type: 'school_program', expected: 96 },
]

/**
 * Cover a class (academics-timetable-cover): Grade 6 A Art in Period 2 waits for Paige Lawson, who
 * hasn't signed in; attendance was taken in Period 1. The teachers free that period, in the order the
 * sheet draws them: who knows the class first.
 */
export const COVER_WAITING = { classKey: '6A', subject: 'Art', period: 2, teacher: 'Paige Lawson', attendanceTakenIn: 'Period 1' } as const
export const COVER_FREE = [
  { name: 'Elena Cooper', knows: 'section', teaches: 'Grade 6 A Science', subject: 'Science', freeUntil: '11:00' },
  { name: 'Kyle Lindgren', knows: 'grade', teaches: 'Grade 6 Music', subject: 'Music', freeUntil: '11:00' },
  { name: 'Gary Park', knows: null, teaches: null, subject: 'History', freeUntil: '12:15' },
] as const
/** asked and covered: the leader asked, or Elena Cooper took it, at 10:48 AM. */
export const COVER_AT = '10:48'

/** The receipts a parent's Fees lists (finance/parent/fees), the latest first: the Carters' three paid bills. */
export const FAMILY_PAID: ReadonlyArray<{ student: string; month: 'Nov' | 'Dec' | 'Jan'; amount: number; by: 'card' | 'bank'; paidOn: string; receipt: string }> = [
  { student: 'Anna Carter', month: 'Jan', amount: 3600, by: 'card', paidOn: '2027-01-28', receipt: 'R-1129' },
  { student: 'Ethan Carter', month: 'Dec', amount: 4500, by: 'bank', paidOn: '2026-12-29', receipt: 'R-1104' },
  { student: 'Ethan Carter', month: 'Nov', amount: 4500, by: 'card', paidOn: '2026-11-25', receipt: 'R-0864' },
]
