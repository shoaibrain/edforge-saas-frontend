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

/** Take attendance: Grade 8 B as its teacher saved it at 9:41 AM. Zoe Morris has no mark: her mother asked for sick leave. */
export const HOMEROOM_ROLL = { classKey: '8B', late: { 'Owen Wright': '09:36' }, absent: ['Simon Myers'], noMark: ['Zoe Morris'], savedAt: '09:41' } as const
/** The section attendance opens on for a period: Math in 9 B, Period 3. */
export const PERIOD_ROLL = { classKey: '9B', subject: 'Math' } as const

type SubjectArea = 'mathematics' | 'science' | 'world_languages' | 'arts' | 'social_studies' | 'technology'
interface DrawnLesson { classKey: string; subject: string; area: SubjectArea; teacher: string; room?: string; /** Weekday (1 = Monday) and period. */ meets: ReadonlyArray<readonly [day: number, period: number]> }
const daily = (period: number) => [1, 2, 3, 4, 5].map((day) => [day, period] as const)
/** The subject classes the Staff, Classes and Today screens name. A class not named here has only its homeroom. */
export const LESSONS: readonly DrawnLesson[] = [
  { classKey: '8B', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: daily(1) },
  { classKey: '10A', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: daily(2) },
  { classKey: '9B', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: daily(3) },
  { classKey: '11A', subject: 'Math', area: 'mathematics', teacher: 'Claire Greene', meets: daily(5) },
  { classKey: '8A', subject: 'Science', area: 'science', teacher: 'Claire Greene', meets: daily(7) },
  { classKey: '10A', subject: 'Science', area: 'science', teacher: 'Claire Greene', meets: [[2, 6], [4, 6]] },
  { classKey: '11B', subject: 'Science', area: 'science', teacher: 'Ryan Doyle', meets: [[1, 2], [3, 2], [5, 2]] },
  { classKey: '8A', subject: 'History', area: 'social_studies', teacher: 'Paul Rivera', meets: daily(4) },
  { classKey: '8B', subject: 'History', area: 'social_studies', teacher: 'Paul Rivera', meets: daily(5) },
  { classKey: '5A', subject: 'Spanish', area: 'world_languages', teacher: 'Allison Porter', meets: daily(1) },
  { classKey: '12A', subject: 'Computing', area: 'technology', teacher: 'Dominic Cooper', meets: daily(6) },
  { classKey: '7A', subject: 'Music', area: 'arts', teacher: 'Kyle Lindgren', meets: daily(8) },
  { classKey: '12B', subject: 'Science', area: 'science', teacher: 'Rebecca Sanders', meets: daily(4) },
  { classKey: '6A', subject: 'Art', area: 'arts', teacher: 'Paige Lawson', meets: [[3, 2]] },
]
/** Today's covers, as Today and Staff draw them. */
export const COVERS = [
  { classKey: '5A', subject: 'Spanish', period: 1, away: 'Allison Porter', by: 'Kyle Lindgren' },
  { classKey: '10A', subject: 'Science', period: 1, away: 'Ryan Doyle', by: 'Paige Young' },
  { classKey: '11B', subject: 'Spanish', period: 1, away: 'Jasmine Garcia', by: 'Angelina Turner' },
  { classKey: '11B', subject: 'Science', period: 2, away: 'Ryan Doyle', by: 'Walter Lawson' },
] as const

type Seen = 'now' | 'never' | 'noTime' | { minutes: number } | { today: string } | { yesterday: string }
interface DrawnStaff { name: string; job: string; department: string; since: number; seen: Seen; /** Drawn for three people only. */ phone?: string }
const person = (name: string, job: string, department: string, since: number, seen: Seen, phone?: string): DrawnStaff => ({ name, job, department, since, seen, ...(phone && { phone: `(970) 555-${phone}` }) })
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
export const LEAVE_KIND: Record<string, 'sick' | 'professional_development' | 'personal' | 'annual'> = {
  Sick: 'sick', 'Training in Ridgeton': 'professional_development', 'Personal, morning': 'personal', Personal: 'personal', Annual: 'annual',
}

/** Today for the organization admin: money in this week, this morning's counter and the late invoices. The week's number of payments is not drawn. */
export const MONEY_TODAY = { week: { total: 273_200, payments: 96 }, morning: { total: 38_400, payments: 14 }, late: { count: 24, amount: 143_280 } } as const
export const STUDENT_LEAVE_KIND: Record<string, 'sick' | 'family' | 'travel'> = { Sick: 'sick', Family: 'family', Travel: 'travel' }
