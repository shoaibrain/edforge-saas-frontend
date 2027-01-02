/**
 * What the approved Calendar (design 2.0.2) draws of the sample school beyond `day.ts`: every class's
 * lessons, the school's own events, exam weeks, who stands in, and a family's bill. Typed and checked
 * against the published @aibrains/shared-types schemas (calendar.test.ts).
 *
 * Test only: never import this from application code.
 */

import type {
  CalendarBlockResponseDto,
  CalendarDateResponseDto,
  HolidaySeedResponse,
  GradingPeriodResponseDto,
  SchoolCalendarResponseDto,
  SchoolLeaveListResponse,
  SectionTimetableRangeResponseDto,
  SectionTimetableResponseDto,
  ShiftProfileResponseDto,
} from '@aibrains/shared-types'
import { SAMPLE, classByKey, name, sampleStudent, staffNamed, type SampleClass, type SampleStaff } from '.'
import { calendarDate, daysBetween, gradingPeriodDto, isSchoolDay, staffLeaveBetween } from './day'
import { WEEK_EVENTS } from './drawn'

type Block = NonNullable<SchoolCalendarResponseDto['blocks']>[number]
type Event = CalendarDateResponseDto['calendarEvents'][number]
type Period = SectionTimetableResponseDto['periods'][number]
type Leave = SchoolLeaveListResponse['items'][number]

const { school, year, tenant } = SAMPLE
const TODAY = SAMPLE.now.date
const ADMIN = SAMPLE.personas.find((persona) => persona.id === 'admin')!.userId
const STAMP = `${year.startDate}T08:00:00.000Z`
const stamp = { createdAt: STAMP, updatedAt: STAMP }
const id = (kind: number, n: number) => `ca1e0000-0000-5000-8${String(kind).padStart(3, '0')}-${String(n).padStart(12, '0')}`

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const weekday = (date: string) => utc(date).getUTCDay()
const staffByKey = new Map(SAMPLE.staff.map((person) => [person.key, person]))
const staff = (key: string): SampleStaff => staffByKey.get(key)!
const RINGS = SAMPLE.bell.map(({ id: periodId, name: periodName, startTime, endTime, kind }, i) => ({ id: periodId, name: periodName, startTime, endTime, order: i + 1, lunch: kind !== 'instructional' }))
const LESSONS = RINGS.filter((ring) => !ring.lunch)
const typeOf = (lunch: boolean) => (lunch ? ('lunch' as const) : ('instructional' as const))

/** Every class's eight lessons on a school day: the subject and who teaches it. */
const TIMETABLE: Record<string, string> = {
  'K': 'English s19, Spanish s19, Math s19, Art s19, Music s19, English s19, Spanish s19, Math s19',
  '1': 'Spanish s20, Math s20, Art s20, Music s20, English s20, Spanish s20, Math s20, Art s20',
  '2': 'Math s21, Art s21, Music s21, English s21, Spanish s21, Math s21, Art s21, Music s21',
  '3A': 'Computing s47, Science s43, Spanish s23, Spanish s22, Computing s38, Math s28, History s46, Math s29',
  '3B': 'Music s26, Math s29, History s34, English s25, Math s37, English s21, History s32, History s36',
  '4A': 'Computing s38, Math s28, History s46, Math s29, Science s45, English s25, Math s29, Math s40',
  '4B': 'Math s37, English s21, History s32, History s36, Science s41, Art s48, Spanish s39, English s20',
  '5A': 'Science s45, English s25, Math s29, Math s40, Science s43, English s24, Health s33, Health s31',
  '5B': 'Science s41, Math s37, Science s45, English s20, Math s29, Computing s47, Science s43, Spanish s23',
  '6A': 'Science s43, Art s48, Health s33, Health s31, English s27, Music s26, Math s37, History s34',
  '6B': 'Math s29, Computing s47, Science s43, Spanish s23, Spanish s22, Computing s38, Math s28, History s46',
  '7A': 'English s27, Music s26, Math s37, History s34, English s25, Math s37, English s21, History s32',
  '7B': 'Spanish s22, Computing s38, Math s28, History s46, Spanish s23, Science s45, English s25, Math s37',
  '8A': 'English s25, Spanish s23, English s21, History s32, History s36, Science s41, Math s30, Spanish s39',
  '8B': 'Math s30, Science s45, English s25, Math s37, Math s40, Science s43, English s24, Health s33',
  '8C': 'History s36, Science s41, Art s48, Science s45, English s20, Math s29, Computing s47, Science s43',
  '9A': 'Math s40, History s32, English s24, Health s33, Health s31, English s27, Music s26, English s24',
  '9B': 'English s20, English s24, Math s30, Science s43, English s24, Spanish s22, Computing s38, Math s28',
  '9C': 'Health s31, English s27, Music s26, English s24, History s34, History s32, Spanish s23, English s21',
  '10A': 'Spanish s23, Math s30, Computing s38, Math s28, History s46, Spanish s23, Science s45, English s25',
  '10B': 'History s34, Health s31, History s36, English s21, History s32, History s36, Science s41, Art s48',
  '10C': 'History s46, History s36, Computing s47, Computing s38, Math s28, Math s40, Health s31, English s27',
  '11A': 'History s32, History s34, Science s41, Art s48, Math s30, English s20, History s36, Computing s47',
  '11B': 'English s24, Science s44, Health s31, English s27, Health s33, Health s31, English s27, Music s26',
  '12A': 'English s21, English s20, English s27, Computing s47, Art s48, Spanish s39, Spanish s22, Computing s38',
  '12B': 'Health s33, Math s40, Math s40, Music s26, Spanish s39, History s34, Art s48, Science s45',
}

/** Claire Greene's lessons on the other days: weekday, period (without lunch), class. */
const GREENE: ReadonlyArray<readonly [number, number, string]> = [
  [1, 3, '10A'], [1, 4, '9B'], [1, 6, '11A'], [1, 7, '8B'], [1, 8, '10A'],
  [2, 1, '9B'], [2, 4, '9B'], [2, 5, '11A'], [2, 7, '8B'], [2, 8, '10A'],
  [4, 1, '9B'], [4, 2, '11A'], [4, 3, '8B'], [4, 6, '8B'], [4, 7, '10A'],
  [5, 7, '10A'], [5, 8, '9B'],
]

/** Ethan Carter's lessons, in 8 B. */
const ETHAN = [
  ['Math', 'Room 203', 'Claire Greene'],
  ['History', 'Room 205', 'Paul Rivera'],
  ['Spanish', 'Room 207', 'Brenda Shepherd'],
  ['Science', 'Science lab', 'Walter Lawson'],
  ['English', 'Room 203', 'Angelina Turner'],
  ['Computing', 'Room 203', 'Dominic Cooper'],
  ['Health', 'Room 203', 'Richard Brennan'],
  ['Art', 'Room 203', 'Paige Lawson'],
] as const

const EXAMS: ReadonlyArray<readonly [name: string, from: string, to: string]> = [
  ['Fall term exams', '2026-11-16', '2026-11-20'],
  ['Winter term exams', '2027-02-12', '2027-02-22'],
  ['Final exams', '2027-06-01', '2027-06-08'],
]

const blocks: Block[] = SAMPLE.closedDays.map((closed, i) => ({
  blockId: id(2, i + 1),
  blockName: closed.name,
  startDate: closed.from,
  endDate: closed.to,
  ...(closed.staffWork ? { blockDescriptor: 'other', childEventType: 'teacher_only' } : closed.from === closed.to ? { blockDescriptor: 'national_observance', childEventType: 'holiday' } : { blockDescriptor: 'school_vacation', childEventType: 'break' }),
}))
const closedOn = (date: string) => blocks.find(({ startDate, endDate }) => startDate <= date && date <= endDate)

export function schoolCalendarDto(): SchoolCalendarResponseDto {
  const dates = daysBetween(year.startDate, year.endDate)
  const months = [...new Set(dates.map((date) => date.slice(0, 7)))]
  return {
    schoolId: school.id,
    academicYearId: year.id,
    calendarSystem: 'gregorian',
    schoolWeek: [1, 2, 3, 4, 5],
    startDate: year.startDate,
    endDate: year.endDate,
    instructionalDays: dates.filter(isSchoolDay).length,
    months: months.map((month) => {
      const own = dates.filter((date) => date.startsWith(month))
      return { calendarMonth: month, startDate: own[0]!, endDate: own[own.length - 1]!, instructionalDays: own.filter(isSchoolDay).length }
    }),
    days: dates.map((date) => {
      const off = closedOn(date)
      const at = { date, weekday: weekday(date), calendarDate: date }
      if (at.weekday % 6 === 0) return { ...at, isInstructionalDay: false, reason: 'weekend' as const, source: 'week' as const }
      if (off) return { ...at, isInstructionalDay: false, reason: off.childEventType === 'teacher_only' ? ('non_instructional' as const) : (off.childEventType as 'break' | 'holiday'), source: 'calendar' as const, name: off.blockName }
      return { ...at, isInstructionalDay: true, source: 'week' as const }
    }),
    blocks,
    terms: year.terms.map(({ id: termId, name: termName, startDate, endDate }, i) => ({ termId, name: termName, startDate, endDate, examStartDate: EXAMS[i]![1], examEndDate: EXAMS[i]![2] })),
    exams: [],
    fees: [{ date: '2027-03-01', feeStructureId: id(3, 1), name: 'February tuition', feeType: 'tuition', frequency: 'monthly' }],
  }
}

/** The same days off, as the calendar's own list gives them. */
export function calendarBlockDtos(): CalendarBlockResponseDto[] {
  return blocks.map((block) => ({
    blockId: block.blockId,
    schoolId: school.id,
    tenantId: tenant.id,
    academicYearId: year.id,
    blockName: block.blockName,
    blockDescriptor: block.blockDescriptor,
    startDate: block.startDate,
    endDate: block.endDate,
    childEventType: block.childEventType!,
    childDateCount: daysBetween(block.startDate, block.endDate).length,
    createdBy: ADMIN,
    updatedBy: ADMIN,
    ...stamp,
  }))
}

/** The terms with their exam weeks, and the day grades and report cards are due. */
export function gradingPeriodDtos(): GradingPeriodResponseDto[] {
  return year.terms.map((term, i) => ({ ...gradingPeriodDto(term, i), gradesDueDate: term.endDate, reportCardDate: term.endDate, examStartDate: EXAMS[i]![1], examEndDate: EXAMS[i]![2] }))
}

/** `kind` is what New event adds one as; the server gives it with the events read alone. */
type Extra = Pick<Event, 'category' | 'audience' | 'gradeLevelScope'> & { type?: Event['eventType']; kind?: string }
const meeting: Extra = { category: 'professional_development', audience: 'faculty' }
const lesson = (...gradeLevelScope: string[]): Extra => ({ category: 'academic', audience: 'students', ...(gradeLevelScope.length > 0 && { gradeLevelScope }) })
const forSchool: Extra = { category: 'community', audience: 'all' }
const health = (...gradeLevelScope: string[]): Extra => ({ kind: 'health', category: 'community', audience: 'students', gradeLevelScope })
const fees: Extra = { kind: 'fees', category: 'administrative', audience: 'faculty' }

/** What the school has put on its days, in the order it starts: who each is for. `drawn.ts` has where they are and who runs them. */
const EVENTS: ReadonlyArray<readonly [date: string, start: string, end: string, title: string, extra: Extra]> = [
  ['2027-02-08', '10:00', '10:45', 'Assembly: Black History Month', forSchool],
  ['2027-02-08', '13:00', '14:00', 'Library week opens', lesson()],
  ['2027-02-08', '15:30', '16:15', 'Student council meets', { category: 'administrative', audience: 'faculty' }],
  ['2027-02-09', '09:00', '09:45', 'Vision screening, Grades 3 and 4', health('3', '4')],
  ['2027-02-09', '10:00', '10:30', 'Fire drill', { ...forSchool, kind: 'drill' }],
  ['2027-02-09', '10:15', '11:00', 'Bike safety talk, Grades 6 and 7', { category: 'community', audience: 'students', gradeLevelScope: ['6', '7'] }],
  ['2027-02-09', '11:30', '12:15', 'February tuition check', fees],
  ['2027-02-09', '13:00', '14:00', 'Grade 11 science project check', lesson('11')],
  ['2027-02-09', '15:15', '16:00', 'Grading review, Grade 10', { ...meeting, gradeLevelScope: ['10'] }],
  ['2027-02-10', '', '', 'February tuition goes out', fees],
  ['2027-02-10', '09:00', '09:30', 'Morning briefing', meeting],
  ['2027-02-10', '11:00', '11:45', 'Library visit, Grade 3', lesson('3')],
  ['2027-02-10', '14:45', '15:00', 'Grade 4 back from the science museum', { category: 'community', audience: 'students', gradeLevelScope: ['4'] }],
  ['2027-02-10', '15:30', '16:10', 'Staff meeting', meeting],
  ['2027-02-10', '16:00', '17:00', 'Soccer practice, under 14', { kind: 'club', category: 'community', audience: 'students', gradeLevelScope: ['9', '10'] }],
  ['2027-02-11', '09:00', '12:00', 'Science fair set-up', lesson('10')],
  ['2027-02-11', '09:30', '11:30', 'Mock interviews, Grade 12', lesson('12')],
  ['2027-02-11', '12:15', '13:45', 'Hearing screening, Grade 9', health('9')],
  ['2027-02-11', '13:00', '16:00', 'Parent-teacher meetings, Grades 8 to 12', { type: 'conference_day', category: 'community', audience: 'parents', gradeLevelScope: ['8', '9', '10', '11', '12'] }],
  ['2027-02-11', '15:00', '15:45', 'Admissions visit, 2 families', { category: 'administrative', audience: 'faculty' }],
  ['2027-02-11', '16:00', '16:30', 'Exams due from teachers', { category: 'assessment', audience: 'faculty' }],
  ['2027-02-12', '09:15', '09:45', 'Proctors’ briefing', { ...meeting, gradeLevelScope: ['6', '7', '8', '9', '10', '11', '12'] }],
  ['2027-02-12', '10:00', '12:30', 'Exams, Grades 9 to 12', { type: 'exam_window', category: 'assessment', audience: 'all', gradeLevelScope: ['9', '10', '11', '12'] }],
  ['2027-02-12', '13:00', '15:30', 'Exams, Grades 6 to 8', { type: 'exam_window', category: 'assessment', audience: 'all', gradeLevelScope: ['6', '7', '8'] }],
  ['2027-02-12', '15:30', '16:15', 'Clubs: art, chess and coding', { ...forSchool, kind: 'club' }],
  ['2027-02-24', '10:00', '16:00', 'Parent meetings, Kindergarten to Grade 7', { type: 'conference_day', category: 'community', audience: 'parents', gradeLevelScope: ['K', '1', '2', '3', '4', '5', '6', '7'] }],
]

/** The one change the week's story has parents still to see. */
const UNSEEN: Record<string, number> = { 'Grade 4 back from the science museum': 3 }

const club: Extra = { kind: 'club', category: 'community', audience: 'students' }
const classTests: Extra = { type: 'exam_window', category: 'assessment', audience: 'all', gradeLevelScope: ['8'] }

/** What only the approved month draws, on the weeks around the one the other screens tell. */
const MONTH_EVENTS: typeof EVENTS = [
  ['2027-02-01', '09:30', '10:30', 'Swimming, Grade 7', { ...club, gradeLevelScope: ['7'] }],
  ['2027-02-01', '15:30', '16:30', 'Eco club clean-up', club],
  ['2027-02-02', '13:00', '14:00', 'Grade 10 debate', lesson('10')],
  ['2027-02-04', '09:00', '09:30', 'Teachers’ training', meeting],
  ['2027-02-04', '10:00', '11:00', 'Grade 10 debate', lesson('10')],
  ['2027-02-04', '13:00', '14:00', 'Class tests, Grade 8', classTests],
  ['2027-02-05', '', '', 'Fee reminders go out', fees],
  ['2027-02-05', '16:00', '17:00', 'Board meeting', meeting],
  ['2027-02-16', '09:00', '10:00', 'Science quiz', lesson()],
  ['2027-02-16', '15:30', '16:30', 'Teachers’ training', meeting],
  ['2027-02-16', '16:00', '17:00', 'Grade 10 debate', lesson('10')],
  ['2027-02-17', '', '', 'Fee reminders go out', fees],
  ['2027-02-17', '09:30', '10:00', 'Reading week', lesson()],
  ['2027-02-18', '13:00', '15:00', 'Soccer game at Fenwick Prep', club],
  ['2027-02-18', '15:00', '16:00', 'Parent visit day', forSchool],
  ['2027-02-22', '', '', 'Fee reminders go out', fees],
  ['2027-02-22', '15:30', '16:30', 'Grade 10 debate', lesson('10')],
  ['2027-02-23', '13:00', '14:00', 'Spelling bee final', lesson()],
  ['2027-02-25', '', '', 'Fee reminders go out', fees],
  ['2027-02-25', '16:00', '17:00', 'Board meeting', meeting],
  ['2027-02-26', '13:00', '14:00', 'Science quiz', lesson()],
  ['2027-03-01', '16:00', '17:00', 'Board meeting', meeting],
  ['2027-03-02', '13:00', '14:00', 'Class tests, Grade 8', classTests],
  ['2027-03-03', '09:30', '10:00', 'Reading week', lesson()],
  ['2027-03-04', '09:00', '09:30', 'Teachers’ training', meeting],
  ['2027-03-05', '09:30', '10:30', 'Swimming, Grade 7', { ...club, gradeLevelScope: ['7'] }],
]

interface OnDate {
  date: string
  event: Event
  kind?: string
}

/** What is on each date, in the order it starts. */
function onDate(date: string, wholeMonth: boolean): OnDate[] {
  return (wholeMonth ? [...EVENTS, ...MONTH_EVENTS] : EVENTS)
    .filter(([on]) => on === date)
    .map(([, startTime, endTime, description, { type = 'school_program', kind, ...extra }]) => ({
      date,
      event: { eventType: type, description, isAllDay: !startTime, ...(startTime && { startTime, endTime }), ...extra },
      ...(kind && { kind }),
    }))
}
const inYear = (from: string, to: string) => daysBetween(from < year.startDate ? year.startDate : from, to > year.endDate ? year.endDate : to)
const wholeDay = (date: string) => calendarDate(date).calendarEvents.filter((event) => event.isAllDay)

export function calendarDateDtos(from: string, to: string, wholeMonth = false): CalendarDateResponseDto[] {
  return inYear(from, to).map((date) => ({ ...calendarDate(date), calendarEvents: [...wholeDay(date), ...onDate(date, wholeMonth).map(({ event }) => event)] }))
}

/** GET /schools/:id/calendar-events?from=&to=: the same events for staff, with what the server keeps beside each. */
export function calendarEventDtos(from: string, to: string, wholeMonth = false) {
  return inYear(from, to).flatMap((date) =>
    [...wholeDay(date).map((event): OnDate => ({ date, event })), ...onDate(date, wholeMonth)].map(({ event, kind }, i) => {
      const { where: location, expected, run } = WEEK_EVENTS.find(({ what, day }) => day === date && what === event.description) ?? {}
      const unseen = UNSEEN[event.description ?? '']
      return {
        ...event,
        date,
        eventKey: `${event.eventType}.${date.replaceAll('-', '')}${String(i).padStart(2, '0')}.0`,
        ...(kind && { kind }),
        ...(location && { location }),
        ...(expected && { expectedHeadcount: expected }),
        ...(run && { responsibleStaffIds: run.map((who) => staffNamed(who).id), responsibleStaff: run.map((who) => ({ staffId: staffNamed(who).id, name: who })) }),
        changeStamp: `${date}-${i}`,
        seenByMe: true,
        ...(unseen && { unseenCount: unseen }),
      }
    }),
  )
}

/** Who stands in for the two away all day. */
const STAND_IN: Record<string, string> = { 'Allison Porter': 'Kyle Lindgren', 'Ryan Doyle': 'Walter Lawson' }

export function leaveDto(from: string, to: string): SchoolLeaveListResponse {
  const items = staffLeaveBetween(from, to, 'approved').map((leave): Leave => {
    const standIn = STAND_IN[leave.staffName ?? '']
    return { ...leave, schoolName: school.name, ...(standIn && { substituteStaffId: staffNamed(standIn).id, substituteStaffName: standIn }) }
  })
  return { items, truncated: false }
}

/** Classes whose attendance isn't in on the day the design draws. */
const NOT_MARKED = new Set(['7A', '9B'])

function period(ring: (typeof RINGS)[number], each: SampleClass, courseName: string, room: string, teacher: SampleStaff, date: string): Period {
  const today = date === TODAY
  const covered = today && each.key === '11B' && ring.name === 'Period 2'
  const nobody = today && each.key === '6A' && ring.name === 'Period 2'
  const away = staffNamed('Ryan Doyle')
  const own = covered ? away : teacher
  return {
    order: ring.order,
    classPeriodId: ring.id,
    periodName: ring.name,
    startTime: ring.startTime,
    endTime: ring.endTime,
    sectionId: each.id,
    sectionName: each.name,
    courseName,
    room,
    staff: [{ staffId: own.id, name: name(own), role: 'primary' }],
    cover: covered ? { substituteStaffId: teacher.id, substituteName: name(teacher), absentStaffId: away.id } : null,
    coverNeeded: nobody ? { absentStaffId: teacher.id, absentName: name(teacher) } : null,
    attendanceTaken: date < TODAY || (today && !NOT_MARKED.has(each.key)),
  }
}

function schoolPeriods(date: string): Period[] {
  return SAMPLE.classes.flatMap((each) =>
    TIMETABLE[each.key]!.split(', ').map((entry, i) => {
      const [subject, teacher] = entry.split(' ') as [string, string]
      return period(LESSONS[i]!, each, subject, each.room, staff(teacher), date)
    }),
  )
}

function ownPeriods(persona: string | undefined, date: string): Period[] {
  if (persona === 'student') {
    const each = SAMPLE.classes.find(({ id: classId }) => classId === sampleStudent(SAMPLE.personas.find(({ id: who }) => who === 'student')!.studentId!).classId)!
    return ETHAN.map(([subject, room, teacher], i) => period(LESSONS[i]!, each, subject, room, staffNamed(teacher), date))
  }
  if (persona !== 'teacher') return []
  const greene = staffNamed('Claire Greene')
  if (weekday(date) === 3) return schoolPeriods(date).filter(({ staff: [first] }) => first!.staffId === greene.id).sort((a, b) => a.order - b.order)
  return GREENE.filter(([day]) => day === weekday(date)).map(([, at, key]) => period(LESSONS[at - 1]!, classByKey(key), 'Math', classByKey(key).room, greene, date))
}

/** GET /academics/sections?view=timetable&date=: the whole school's day, or one person's. */
export function timetableDto(date: string, whose: 'school' | 'me', persona?: string): SectionTimetableResponseDto {
  const open = isSchoolDay(date)
  return {
    date,
    schoolId: school.id,
    isSchoolDay: open,
    bell: open ? { bellScheduleId: id(6, 1), name: 'Regular day', dayType: 'regular', source: 'effective_default' } : null,
    periods: open ? (whose === 'school' ? schoolPeriods(date) : ownPeriods(persona, date)) : [],
  }
}

/** GET /academics/sections?view=timetable&from=&to=&scope=me. */
export function timetableRangeDto(from: string, to: string, persona?: string): SectionTimetableRangeResponseDto {
  const dates = daysBetween(from, to)
  return {
    schoolId: school.id,
    from,
    to,
    scope: 'me',
    items: dates.filter(isSchoolDay).flatMap((date) => ownPeriods(persona, date).map((each) => ({ ...each, date }))),
    nonSchoolDates: dates.filter((date) => !isSchoolDay(date)),
  }
}

export function shiftProfileDto(date: string): ShiftProfileResponseDto {
  const open = isSchoolDay(date)
  return {
    date,
    classification: open ? 'regular' : weekday(date) % 6 === 0 ? 'weekend' : 'holiday',
    isInstructionalDay: open,
    dayOfWeek: utc(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }).toLowerCase(),
    reason: open ? 'default bell' : 'no school',
    bell: open
      ? {
          bellScheduleId: id(6, 1),
          name: 'Regular day',
          dayType: 'regular',
          source: 'effective_default',
          periods: RINGS.map(({ id: classPeriodId, name: ringName, startTime, endTime, order, lunch }) => ({ classPeriodId, name: ringName, startTime, endTime, periodType: typeOf(lunch), isAcademic: !lunch, order })),
        }
      : null,
  }
}

/** GET /finance/schools/:id/invoices as Sarah Carter's sign-in gets it: her own children's open bills. */
export function familyInvoices() {
  const ethan = sampleStudent(SAMPLE.personas.find((persona) => persona.id === 'student')!.studentId!)
  const amount = 4500
  return [
    {
      id: id(7, 1),
      invoiceNumber: 'INV-2026-0412',
      studentAccountId: id(7, 2),
      studentId: ethan.id,
      studentName: name(ethan),
      schoolId: school.id,
      schoolName: school.name,
      academicYear: year.name,
      billingPeriod: 'January 2027',
      lineItems: [{ id: id(7, 3), feeStructureId: id(3, 1), description: 'Tuition', amount, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: amount, feeType: 'tuition' }],
      subtotal: amount,
      taxTotal: 0,
      discountTotal: 0,
      grandTotal: amount,
      amountPaid: 0,
      amountDue: amount,
      currency: 'USD' as const,
      dueDate: '2027-01-30',
      issuedDate: '2027-01-10',
      status: 'overdue' as const,
      gradeLevel: ethan.gradeLevel,
      ...stamp,
    },
  ]
}

/** GET /holiday-seeds: the year's public holidays, as a new school is offered them. */
export function holidaySeedDto(): HolidaySeedResponse {
  const listed = { category: 'national' as const, source: 'federal list' }
  const singleDay = [
    ['2027-01-18', 'Martin Luther King Jr. Day'],
    ['2027-02-15', 'Presidents’ Day'],
    ['2027-05-31', 'Memorial Day'],
  ].map(([date, title]) => ({ ...listed, date: date!, name: title!, eventType: 'holiday' as const }))
  const blocks = [
    ['2026-11-25', '2026-11-27', 'Thanksgiving break'],
    ['2026-12-21', '2027-01-01', 'Winter break'],
  ].map(([startDate, endDate, title]) => ({ ...listed, startDate: startDate!, endDate: endDate!, name: title!, eventType: 'break' as const }))
  return {
    appliedFallback: 'exact',
    seed: {
      archetype: tenant.archetype,
      region: 'USA',
      academicYearLabel: year.name,
      bsYear: 2083,
      source: { seedId: 'sample-school', version: '1', status: 'confirmed' },
      generatedFrom: 'sample school',
      notes: '',
      totals: { blocks: blocks.length, singleDay: singleDay.length, blockDays: 15 },
      blocks,
      singleDay,
    },
  }
}

/** Ethan's work due on Thursday, as the approved Calendar draws it. */
export function familyDueDtos() {
  return ['English reading, chapter 7', 'Science lab write-up'].map((title, index) => ({
    dueDate: '2027-02-11',
    classworkItemId: id(8, index + 1),
    sectionId: id(8, index + 11),
    title,
    className: title.split(' ')[0]!,
  }))
}
