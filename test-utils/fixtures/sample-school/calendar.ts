/**
 * The sample school's calendar as the API returns it: its bell, timetable, days off, exams, events,
 * leave and bills, as the approved Calendar draws them. Typed and checked against the published
 * @aibrains/shared-types schemas (calendar.test.ts).
 *
 * Test only: never import this from application code.
 */

import type {
  CalendarBlockResponseDto,
  CalendarDateResponseDto,
  ClassPeriodResponseDto,
  GradingPeriodResponseDto,
  SchoolCalendarResponseDto,
  SchoolLeaveListResponse,
  SectionsSummaryResponseDto,
  SectionTimetableRangeResponseDto,
  SectionTimetableResponseDto,
  ShiftProfileResponseDto,
} from '@aibrains/shared-types'
import { SAMPLE, sampleStudent, type SampleClass, type SampleStaff } from '.'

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

const DAY = 24 * 60 * 60 * 1000
const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const iso = (time: number) => new Date(time).toISOString().slice(0, 10)
const weekday = (date: string) => utc(date).getUTCDay()
export function daysFrom(from: string, to: string): string[] {
  const out: string[] = []
  for (let time = utc(from).getTime(); time <= utc(to).getTime(); time += DAY) out.push(iso(time))
  return out
}

const staffByKey = new Map(SAMPLE.staff.map((person) => [person.key, person]))
const classByKey = new Map(SAMPLE.classes.map((each) => [each.key, each]))
const staff = (key: string): SampleStaff => staffByKey.get(key)!
const classOf = (key: string): SampleClass => classByKey.get(key)!
const byName = (full: string): SampleStaff => SAMPLE.staff.find((person) => `${person.firstName} ${person.lastName}` === full)!
const nameOf = (person: { firstName: string; lastName: string }) => `${person.firstName} ${person.lastName}`

/** The bell. */
const BELL = [
  ['Period 1', '09:30', '10:15'],
  ['Period 2', '10:15', '11:00'],
  ['Period 3', '11:00', '11:45'],
  ['Lunch', '11:45', '12:15'],
  ['Period 4', '12:15', '13:00'],
  ['Period 5', '13:00', '13:45'],
  ['Period 6', '13:45', '14:30'],
  ['Period 7', '14:30', '15:15'],
  ['Period 8', '15:15', '16:00'],
] as const
const RINGS = BELL.map(([name, startTime, endTime], i) => ({ id: id(1, i + 1), name, startTime, endTime, order: i + 1, lunch: name === 'Lunch' }))
const LESSONS = RINGS.filter((ring) => !ring.lunch)
const typeOf = (lunch: boolean) => (lunch ? ('lunch' as const) : ('instructional' as const))

export function classPeriodDtos(): ClassPeriodResponseDto[] {
  return RINGS.map(({ id: periodId, name, startTime, endTime, order, lunch }) => ({
    periodId,
    schoolId: school.id,
    tenantId: tenant.id,
    classPeriodName: name,
    startTime,
    endTime,
    durationMinutes: lunch ? 30 : 45,
    sortOrder: order,
    periodType: typeOf(lunch),
    isAcademic: !lunch,
    ...stamp,
  }))
}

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
  '10B': 'History s34, Science s44, History s36, English s21, History s32, History s36, Science s41, Art s48',
  '10C': 'History s46, History s36, Computing s47, Computing s38, Math s28, Math s40, Health s31, English s27',
  '11A': 'History s32, History s34, Science s41, Art s48, Math s30, English s20, History s36, Computing s47',
  '11B': 'English s24, Math s40, Health s31, English s27, Health s33, Health s31, English s27, Music s26',
  '12A': 'English s21, English s20, English s27, Computing s47, Art s48, Spanish s39, Spanish s22, Computing s38',
  '12B': 'Health s33, Health s31, Math s40, Music s26, Spanish s39, History s34, Art s48, Science s45',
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

const CLOSED: ReadonlyArray<readonly [name: string, from: string, to: string, descriptor: Block['blockDescriptor'], type: NonNullable<Block['childEventType']>]> = [
  ['Labor Day', '2026-09-07', '2026-09-07', 'national_observance', 'holiday'],
  ['Indigenous Peoples’ Day', '2026-10-12', '2026-10-12', 'national_observance', 'holiday'],
  ['Thanksgiving break', '2026-11-25', '2026-11-27', 'school_vacation', 'break'],
  ['Winter break', '2026-12-21', '2027-01-01', 'school_vacation', 'break'],
  ['Martin Luther King Jr. Day', '2027-01-18', '2027-01-18', 'national_observance', 'holiday'],
  ['Presidents’ Day', '2027-02-15', '2027-02-15', 'national_observance', 'holiday'],
  ['Staff learning day', '2027-02-19', '2027-02-19', 'other', 'teacher_only'],
  ['Conference day', '2027-02-24', '2027-02-24', 'other', 'teacher_only'],
  ['Spring break', '2027-03-15', '2027-03-19', 'school_vacation', 'break'],
  ['Memorial Day', '2027-05-31', '2027-05-31', 'national_observance', 'holiday'],
]
const EXAMS: ReadonlyArray<readonly [name: string, from: string, to: string]> = [
  ['Fall term exams', '2026-11-16', '2026-11-20'],
  ['Winter term exams', '2027-02-12', '2027-02-22'],
  ['Final exams', '2027-06-01', '2027-06-08'],
]

const blocks: Block[] = CLOSED.map(([blockName, startDate, endDate, blockDescriptor, childEventType], i) => ({ blockId: id(2, i + 1), blockName, blockDescriptor, startDate, endDate, childEventType }))
const closedOn = (date: string) => CLOSED.find(([, from, to]) => from <= date && date <= to)
const isWeekend = (date: string) => weekday(date) === 0 || weekday(date) === 6
const inYear = (date: string) => year.startDate <= date && date <= year.endDate
export const isSchoolDay = (date: string) => inYear(date) && !isWeekend(date) && !closedOn(date)

export function schoolCalendarDto(): SchoolCalendarResponseDto {
  const dates = daysFrom(year.startDate, year.endDate)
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
      if (isWeekend(date)) return { ...at, isInstructionalDay: false, reason: 'weekend' as const, source: 'week' as const }
      if (off) return { ...at, isInstructionalDay: false, reason: off[4] === 'break' ? ('break' as const) : off[4] === 'holiday' ? ('holiday' as const) : ('non_instructional' as const), source: 'calendar' as const, name: off[0] }
      return { ...at, isInstructionalDay: true, source: 'week' as const }
    }),
    blocks,
    terms: year.terms.map(({ id: termId, name, startDate, endDate }, i) => ({ termId, name, startDate, endDate, examStartDate: EXAMS[i]![1], examEndDate: EXAMS[i]![2] })),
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
    childDateCount: daysFrom(block.startDate, block.endDate).length,
    createdBy: ADMIN,
    updatedBy: ADMIN,
    ...stamp,
  }))
}

export function gradingPeriodDtos(): GradingPeriodResponseDto[] {
  return year.terms.map(({ id: termId, name, startDate, endDate }, i) => ({
    termId,
    yearId: year.id,
    schoolId: school.id,
    name,
    termType: 'trimester',
    sequence: i + 1,
    startDate,
    endDate,
    gradesDueDate: endDate,
    reportCardDate: endDate,
    examStartDate: EXAMS[i]![1],
    examEndDate: EXAMS[i]![2],
    isActive: true,
    ...stamp,
  }))
}

type Extra = Pick<Event, 'category' | 'audience' | 'gradeLevelScope'> & { type?: Event['eventType'] }
const meeting: Extra = { category: 'professional_development', audience: 'faculty' }
const lesson = (...gradeLevelScope: string[]): Extra => ({ category: 'academic', audience: 'students', ...(gradeLevelScope.length > 0 && { gradeLevelScope }) })
const forSchool: Extra = { category: 'community', audience: 'all' }

/** What the school has put on its days, in the order it starts. */
const EVENTS: ReadonlyArray<readonly [date: string, start: string, end: string, title: string, extra: Extra]> = [
  ['2027-02-08', '10:00', '10:45', 'Assembly: Black History Month', forSchool],
  ['2027-02-08', '13:00', '14:00', 'Library week opens', lesson()],
  ['2027-02-08', '15:30', '16:15', 'Student council meets', { category: 'community', audience: 'faculty' }],
  ['2027-02-09', '10:00', '10:30', 'Fire drill', forSchool],
  ['2027-02-09', '10:15', '11:00', 'Bike safety talk, Grades 6 and 7', { category: 'community', audience: 'students', gradeLevelScope: ['6', '7'] }],
  ['2027-02-09', '13:00', '14:00', 'Grade 11 science project check', lesson('11')],
  ['2027-02-09', '15:15', '16:00', 'Grading review, Grade 10', meeting],
  ['2027-02-10', '09:00', '09:30', 'Morning briefing', meeting],
  ['2027-02-10', '11:00', '11:45', 'Library visit, Grade 3', lesson('3')],
  ['2027-02-10', '14:45', '15:00', 'Grade 4 back from the science museum', { category: 'community', audience: 'students', gradeLevelScope: ['4'] }],
  ['2027-02-10', '15:30', '16:10', 'Staff meeting', meeting],
  ['2027-02-10', '16:00', '17:00', 'Soccer practice, under 14', { category: 'community', audience: 'students', gradeLevelScope: ['9', '10'] }],
  ['2027-02-11', '09:00', '12:00', 'Science fair set-up', lesson('10')],
  ['2027-02-11', '09:30', '11:30', 'Mock interviews, Grade 12', lesson('12')],
  ['2027-02-11', '13:00', '16:00', 'Parent-teacher meetings, Grades 8 to 12', { type: 'conference_day', category: 'community', audience: 'parents', gradeLevelScope: ['8', '9', '10', '11', '12'] }],
  ['2027-02-11', '15:00', '15:45', 'Admissions visit, 2 families', { category: 'administrative', audience: 'faculty' }],
  ['2027-02-11', '16:00', '16:30', 'Exams due from teachers', { category: 'assessment', audience: 'faculty' }],
  ['2027-02-12', '09:15', '09:45', 'Proctors’ briefing', meeting],
  ['2027-02-12', '10:00', '12:30', 'Exams, Grades 9 to 12', { type: 'exam_window', category: 'assessment', audience: 'all', gradeLevelScope: ['9', '10', '11', '12'] }],
  ['2027-02-12', '13:00', '15:30', 'Exams, Grades 6 to 8', { type: 'exam_window', category: 'assessment', audience: 'all', gradeLevelScope: ['6', '7', '8'] }],
  ['2027-02-12', '15:30', '16:15', 'Clubs: art, chess and coding', forSchool],
  ['2027-02-24', '10:00', '16:00', 'Parent meetings, Kindergarten to Grade 7', { type: 'conference_day', category: 'community', audience: 'parents', gradeLevelScope: ['K', '1', '2', '3', '4', '5', '6', '7'] }],
]

export function calendarDateDtos(from: string, to: string): CalendarDateResponseDto[] {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
  return daysFrom(from < year.startDate ? year.startDate : from, to > year.endDate ? year.endDate : to).map((date) => {
    const off = closedOn(date)
    return {
      calendarDateId: id(4, Math.round(utc(date).getTime() / DAY)),
      schoolId: school.id,
      academicYearId: year.id,
      tenantId: tenant.id,
      date,
      calendarEvents: EVENTS.filter(([on]) => on === date).map(([, startTime, endTime, description, { type = 'school_program', ...extra }]) => ({ eventType: type, description, isAllDay: false, startTime, endTime, ...extra })),
      isInstructionalDay: isSchoolDay(date),
      isHoliday: off?.[4] === 'holiday',
      isWeekend: isWeekend(date),
      dayOfWeek: days[weekday(date)]!,
      ...stamp,
    }
  })
}

const LEAVE: ReadonlyArray<readonly [name: string, type: Leave['leaveType'], from: string, to: string, standIn: string]> = [
  ['Allison Porter', 'sick', '2027-02-10', '2027-02-10', 'Kyle Lindgren'],
  ['Ryan Doyle', 'professional_development', '2027-02-10', '2027-02-12', 'Walter Lawson'],
]

export function leaveDto(from: string, to: string): SchoolLeaveListResponse {
  return {
    items: LEAVE.filter(([, , start, end]) => start <= to && from <= end).map(([name, leaveType, startDate, endDate, standIn], i) => ({
      leaveId: id(5, i + 1),
      staffId: byName(name).id,
      staffName: name,
      tenantId: tenant.id,
      schoolId: school.id,
      schoolName: school.name,
      leaveType,
      startDate,
      endDate,
      durationType: 'full_day',
      totalDays: daysFrom(startDate, endDate).length,
      status: 'approved',
      substituteStaffId: byName(standIn).id,
      substituteStaffName: standIn,
      ...stamp,
    })),
    truncated: false,
  }
}

/** Classes whose attendance isn't in on the day the design draws. */
const NOT_MARKED = new Set(['7A', '9B'])

function period(ring: (typeof RINGS)[number], each: SampleClass, courseName: string, room: string, teacher: SampleStaff, date: string): Period {
  const today = date === TODAY
  const covered = today && each.key === '10B' && ring.name === 'Period 2'
  const nobody = today && each.key === '6A' && ring.name === 'Period 2'
  const away = byName('Ryan Doyle')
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
    staff: [{ staffId: own.id, name: nameOf(own), role: 'primary' }],
    cover: covered ? { substituteStaffId: teacher.id, substituteName: nameOf(teacher), absentStaffId: away.id } : null,
    coverNeeded: nobody ? { absentStaffId: teacher.id, absentName: nameOf(teacher) } : null,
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
    return ETHAN.map(([subject, room, teacher], i) => period(LESSONS[i]!, each, subject, room, byName(teacher), date))
  }
  if (persona !== 'teacher') return []
  const greene = byName('Claire Greene')
  if (weekday(date) === 3) return schoolPeriods(date).filter(({ staff: [first] }) => first!.staffId === greene.id).sort((a, b) => a.order - b.order)
  return GREENE.filter(([day]) => day === weekday(date)).map(([, at, key]) => period(LESSONS[at - 1]!, classOf(key), 'Math', classOf(key).room, greene, date))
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
  const dates = daysFrom(from, to)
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
    classification: open ? 'regular' : isWeekend(date) ? 'weekend' : 'holiday',
    isInstructionalDay: open,
    dayOfWeek: utc(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }).toLowerCase(),
    reason: open ? 'default bell' : 'no school',
    bell: open
      ? {
          bellScheduleId: id(6, 1),
          name: 'Regular day',
          dayType: 'regular',
          source: 'effective_default',
          periods: RINGS.map(({ id: classPeriodId, name, startTime, endTime, order, lunch }) => ({ classPeriodId, name, startTime, endTime, periodType: typeOf(lunch), isAcademic: !lunch, order })),
        }
      : null,
  }
}

export function sectionsSummaryDto(date: string): SectionsSummaryResponseDto {
  return {
    schoolId: school.id,
    date,
    termId: year.terms.find(({ startDate, endDate }) => startDate <= date && date <= endDate)?.id ?? null,
    items: SAMPLE.classes.map((each) => {
      const taken = isSchoolDay(date) && date <= TODAY && !(date === TODAY && NOT_MARKED.has(each.key))
      return {
        sectionId: each.id,
        sectionName: each.name,
        gradeLevel: each.gradeLevel,
        studentCount: each.size,
        attendance: { recordedCount: taken ? each.size : 0, byStatus: {}, state: taken ? ('complete' as const) : ('not_started' as const) },
        gradebook: null,
      }
    }),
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
      studentName: nameOf(ethan),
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
