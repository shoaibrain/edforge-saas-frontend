/**
 * The sample school's day, Wednesday, February 10, 2027 at 10:48 AM: the calendar, the bell, who
 * teaches what and who covers, each class's attendance, and who of the staff is in. The figures come
 * from the design's data file, and from `drawn.ts` where only a screen has them.
 *
 * Test only: never import this from application code.
 */

import type {
  AttendanceListItemDto,
  AttendanceOverviewResponseDto,
  CalendarDateResponseDto,
  ClassPeriodResponseDto,
  CourseResponseDto,
  GradingPeriodResponseDto,
  LeaveRequestResponseDto,
  LessonListDto,
  SectionAttendanceResponseDto,
  SectionGradeMismatchReportDto,
  SectionResponseDto,
  SectionRosterResponseDto,
  SectionsSummaryResponseDto,
  StaffAttendanceDayDto,
  StaffSummaryDto,
  StudentLeaveResponseDto,
  TimetablePeriodDto,
} from '@aibrains/shared-types'
import { SAMPLE, classByKey, name, relatedId, sampleFamily, sampleStaff, sampleStudent, sectionDto, staffDto, staffNamed, studentNamed, studentsOf, userIdOf, type SampleClass, type SampleStaff } from '.'
import { COVERS, EARLIER_ROLLS, ENROLLED_IN_ANOTHER_GRADE, HOMEROOM_ROLL, LEAVE_KIND, LEFT_ON, PROFILES, STAFF_LEAVE_AHEAD, STUDENT_LEAVE_APPROVED, STUDENT_LEAVE_ASKED, STUDENT_LEAVE_KIND, STUDENT_LEAVE_REASON, TEACHER_LEAVE_CLASSES, LESSONS, OWN_LEAVE, NOT_IN_YET, PERIOD_MARKS, PLANNED_TODAY, PRESENT_TODAY, STAFF_LATE, STAFF_LIST, WEEK_EVENTS, seatsIn } from './drawn'

const SCHOOL = SAMPLE.school.id
const TENANT = SAMPLE.tenant.id
const TODAY = SAMPLE.now.date
const STAMP = `${SAMPLE.year.startDate}T08:00:00.000Z`
const stamp = { createdAt: STAMP, updatedAt: STAMP }

/** Mountain Standard Time all winter, UTC-7: a clock time at the school as an instant. */
export const at = (day: string, time: string) => new Date(`${day}T${time}:00.000-07:00`).toISOString()
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()
export const daysBetween = (from: string, to: string): string[] => {
  const out: string[] = []
  for (let day = from; day <= to && out.length < 400; day = addDays(day, 1)) out.push(day)
  return out
}

// ── The calendar ────────────────────────────────────────────────────────────

const closedOn = (day: string) => SAMPLE.closedDays.find((c) => day >= c.from && day <= c.to)
const isWeekend = (day: string) => weekdayOf(day) % 6 === 0
export const isSchoolDay = (day: string) => !isWeekend(day) && !closedOn(day) && day >= SAMPLE.year.startDate && day <= SAMPLE.year.endDate

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
/** The day's events and what the server keeps beside each: the place, who runs it and how many are expected. */
export function eventsOn(day: string, forStaff = true) {
  return WEEK_EVENTS.filter((e) => e.day === day && (forStaff || !e.staff)).map((e) => ({
    event: {
      eventType: e.type ?? 'other', description: e.what, isAllDay: false, startTime: e.from, endTime: e.to, audience: e.staff ? 'faculty' : 'all',
      ...(e.category && { category: e.category }), ...(e.grades && { gradeLevelScope: [...e.grades] }),
    } satisfies CalendarDateResponseDto['calendarEvents'][number],
    detail: { location: e.where, ...(e.run && { responsibleStaffIds: e.run.map((who) => staffNamed(who).id) }), ...(e.expected && { expectedHeadcount: e.expected }) },
    proposed: { ...(e.agenda && { agenda: e.agenda }), ...(e.notSeen !== undefined && { noticeId: noticeIdOf(e) }) },
  }))
}

const noticeIdOf = (e: (typeof WEEK_EVENTS)[number]) => relatedId(SCHOOL, `ad${WEEK_EVENTS.indexOf(e).toString(16).padStart(6, '0')}`)
/** The notices that told families about an event, as edforge #2479's readers answer counts them. */
export function noticeReaders(noticeId: string) {
  const e = WEEK_EVENTS.find((x) => x.notSeen !== undefined && noticeIdOf(x) === noticeId)
  if (!e) return undefined
  const told = e.expected ?? 0
  return { noticeId, audience: 'families', audienceCount: told, readCount: told - e.notSeen!, notReadCount: e.notSeen!, acknowledgedCount: 0, otherReadCount: 0 }
}

/** `forStaff` false leaves out what only staff see, for a parent or student. */
export function calendarDate(day: string, forStaff = true): CalendarDateResponseDto {
  const closed = closedOn(day)
  return {
    calendarDateId: relatedId(SAMPLE.year.id, day.replaceAll('-', '')),
    schoolId: SCHOOL,
    academicYearId: SAMPLE.year.id,
    tenantId: TENANT,
    date: day,
    calendarEvents: closed
      ? [{ eventType: closed.staffWork ? 'teacher_only' : closed.from === closed.to ? 'holiday' : 'break', description: closed.name, isAllDay: true }]
      : [{ eventType: isWeekend(day) ? 'non_instructional_day' : 'instructional_day', isAllDay: true }, ...eventsOn(day, forStaff).map(({ event }) => event)],
    isInstructionalDay: isSchoolDay(day),
    isHoliday: !!closed && !closed.staffWork,
    isWeekend: isWeekend(day),
    dayOfWeek: WEEKDAYS[weekdayOf(day)],
    ...stamp,
  }
}

export function gradingPeriodDto(term: (typeof SAMPLE.year.terms)[number], i: number): GradingPeriodResponseDto {
  return { termId: term.id, yearId: SAMPLE.year.id, schoolId: SCHOOL, name: term.name, termType: 'trimester', sequence: i + 1, startDate: term.startDate, endDate: term.endDate, isActive: true, ...stamp }
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export function classPeriodDto(p: (typeof SAMPLE.bell)[number], i: number): ClassPeriodResponseDto {
  return { periodId: p.id, schoolId: SCHOOL, tenantId: TENANT, classPeriodName: p.name, startTime: p.startTime, endTime: p.endTime, durationMinutes: minutes(p.endTime) - minutes(p.startTime), sortOrder: i + 1, periodType: p.kind, isAcademic: p.kind === 'instructional', ...stamp }
}

// ── Subject classes ─────────────────────────────────────────────────────────

type Lesson = (typeof LESSONS)[number]
export const lessonsOf = (classKey: string): Lesson[] => LESSONS.filter((l) => l.classKey === classKey)
const teachingPeriods = SAMPLE.bell.filter((p) => p.kind === 'instructional')
const periodId = (n: number) => teachingPeriods[n - 1].id
const courseId = (l: Lesson) => relatedId(classByKey(l.classKey).id, `c${LESSONS.findIndex((x) => x.subject === l.subject).toString(16).padStart(7, '0')}`)
const lessonId = (l: Lesson) => relatedId(classByKey(l.classKey).id, `b${LESSONS.indexOf(l).toString(16).padStart(7, '0')}`)

export function courseDto(l: Lesson): CourseResponseDto {
  const c = classByKey(l.classKey)
  return {
    courseId: courseId(l), schoolId: SCHOOL, tenantId: TENANT, courseCode: `${l.subject.slice(0, 4).toUpperCase()}-${c.key}`, courseName: l.subject, gradeLevels: [c.gradeLevel],
    credits: 1, subjectArea: l.area, courseType: 'required', requirement: 'compulsory', typicalDuration: 'year', isActive: true, archived: false, academicYearId: SAMPLE.year.id, ...stamp,
  }
}

export function lessonSectionDto(l: Lesson): SectionResponseDto {
  const c = classByKey(l.classKey)
  const teacher = staffNamed(l.teacher)
  return {
    ...sectionDto(c),
    sectionId: lessonId(l),
    courseId: courseId(l),
    courseCode: courseDto(l).courseCode,
    courseName: l.subject,
    subjectArea: l.area,
    primaryTeacherId: teacher.id,
    primaryTeacherName: name(teacher),
    staff: [{ staffId: teacher.id, classroomPosition: 'TeacherOfRecord', beginDate: SAMPLE.year.startDate }],
    meetings: l.meets.map(([dayOfWeek, period]) => ({ dayOfWeek, classPeriodId: periodId(period) })),
    keepsDailyRegister: false,
    maxEnrollment: seatsIn(c.gradeLevel),
  }
}

export interface SampleSection { dto: SectionResponseDto; class: SampleClass; lesson?: Lesson }
/** Every class the school keeps, in class order: each homeroom, then its subject classes. */
export const SECTIONS: readonly SampleSection[] =
  SAMPLE.classes.flatMap((c) => [{ dto: sectionDto(c), class: c }, ...lessonsOf(c.key).map((l) => ({ dto: lessonSectionDto(l), class: c, lesson: l }))])
export const sectionById = (id: unknown) => SECTIONS.find((s) => s.dto.sectionId === id)

/** A subject class's exam number as its score sheets print it: the grade, then the place in the class list (1001, 0801). */
const examNumber = (x: { gradeLevel: string }, i: number) => `${x.gradeLevel.padStart(2, '0')}${String(i + 1).padStart(2, '0')}`

export function rosterDto(s: SampleSection): SectionRosterResponseDto {
  const students = studentsOf(s.class).map((x, i) => ({
    studentId: x.id, studentName: name(x), studentNumber: x.studentNumber, currentGradeLevel: x.gradeLevel, sectionId: s.dto.sectionId, rollNumber: s.lesson ? examNumber(x, i) : String(i + 1), enrolledAt: `${SAMPLE.year.startDate}T08:00:00.000Z`,
  }))
  return { sectionId: s.dto.sectionId, sectionNumber: s.dto.sectionNumber, ...(s.dto.courseName && { courseName: s.dto.courseName }), students, totalCount: students.length }
}

export function gradeMismatches(): SectionGradeMismatchReportDto {
  const s = studentNamed(ENROLLED_IN_ANOTHER_GRADE.student)
  const c = classByKey(ENROLLED_IN_ANOTHER_GRADE.classKey)
  return {
    schoolId: SCHOOL, academicYearId: SAMPLE.year.id, sectionsChecked: SAMPLE.classes.length, studentsChecked: SAMPLE.students.length, mismatchCount: 1,
    sections: [{ sectionId: c.id, sectionName: c.name, courseId: '', academicYearId: SAMPLE.year.id, courseGrades: [c.gradeLevel], students: [{ studentId: s.id, studentName: name(s), studentNumber: s.studentNumber, gradeLevel: ENROLLED_IN_ANOTHER_GRADE.enrolledGrade }] }],
  }
}

// ── The timetable ───────────────────────────────────────────────────────────

export const staffRef = (p: SampleStaff) => ({ staffId: p.id, name: name(p), role: 'primary' as const })
const leaveIdOf = (staffId: string) => relatedId(staffId, 'f0000000')

/** Every class in every period of a school day: its subject and teacher where a screen names them, else the class alone. */
export function periodsOn(day: string): TimetablePeriodDto[] {
  if (!isSchoolDay(day)) return []
  const taken = takenOn(day)
  return teachingPeriods.flatMap((p, i) =>
    SAMPLE.classes.map((c): TimetablePeriodDto => {
      const cover = day === TODAY ? COVERS.find((x) => x.classKey === c.key && x.period === i + 1) : undefined
      const lesson = LESSONS.find((l) => l.classKey === c.key && l.meets.some(([d, n]) => d === weekdayOf(day) && n === i + 1) && (!cover || l.subject === cover.subject))
      const teacher = cover ? staffNamed(cover.away) : lesson && staffNamed(lesson.teacher)
      const by = cover && staffNamed(cover.by)
      return {
        order: i + 1,
        classPeriodId: p.id,
        periodName: p.name,
        startTime: p.startTime,
        endTime: p.endTime,
        sectionId: lesson ? lessonId(lesson) : c.id,
        sectionName: c.name,
        courseName: cover?.subject ?? lesson?.subject ?? null,
        room: c.room,
        staff: teacher ? [staffRef(teacher)] : [],
        cover: by && teacher ? { substituteStaffId: by.id, substituteName: name(by), leaveId: leaveIdOf(teacher.id), absentStaffId: teacher.id } : null,
        attendanceTaken: taken && taken.has(lesson ? lessonId(lesson) : c.id),
      }
    }),
  )
}

/** The classes marked on a day, a class with two periods once. Past days are not held, so not known. */
const takenOn = (day: string): Set<string> | null =>
  day < TODAY ? null : new Set(day === TODAY ? SECTIONS.filter((s) => (s.lesson ? marksOf(s.lesson) : presentIn(s.class) !== null)).map((s) => s.dto.sectionId) : [])

/** A subject class's lesson plan: only what a screen names for today. */
export function lessonList(s: SampleSection): LessonListDto {
  const items = PLANNED_TODAY.filter((l) => l.classKey === s.class.key && l.subject === s.lesson?.subject).map((l) => ({
    lessonId: relatedId(s.dto.sectionId, 'd0000000'), sectionId: s.dto.sectionId, title: l.title, plannedOn: TODAY, updatedAt: at(addDays(TODAY, -2), '16:00'), version: 1,
  }))
  return { items, coverage: { total: items.length, covered: 0, overdue: 0 } }
}

// ── Attendance ──────────────────────────────────────────────────────────────

const presentIn = (c: SampleClass) => PRESENT_TODAY[c.key]
/** A subject class's marks today. The server keeps one mark for each student, class and day, whichever period it was taken in. */
const marksOf = (l?: Lesson) => PERIOD_MARKS.find((m) => m.classKey === l?.classKey && m.subject === l.subject)
/** One class's day: how many are in, and when it was saved. Undefined when nobody has marked it. */
function dayOf({ class: c, lesson }: SampleSection) {
  if (lesson) {
    const marks = marksOf(lesson)
    if (!marks) return undefined
    const late = Object.keys(marks.late).length
    return { in: c.size - marks.absent.length, savedAt: marks.savedAt, byStatus: { present: c.size - marks.absent.length - late, absent: marks.absent.length, ...(late && { late }) } as Record<string, number> }
  }
  const present = presentIn(c)
  if (present === null) return undefined
  return { in: present, savedAt: c.key === HOMEROOM_ROLL.classKey ? HOMEROOM_ROLL.savedAt : '09:40', byStatus: { present, absent: c.size - present } as Record<string, number> }
}

export function todaySummary() {
  const a = SAMPLE.attendanceToday
  const recorded = a.in + a.late + a.absent
  return { date: TODAY, totalStudents: SAMPLE.students.length, totalRecorded: recorded, present: a.in, late: a.late, absent: a.absent, excused: 0, notMarked: a.notMarked, attendanceRate: Math.round(((a.in + a.late) / recorded) * 1000) / 10 }
}

/**
 * The day's attendance. The school's totals are Today's (412 in); the classes are the Classes
 * screen's, which was drawn at 10:20 AM and adds up to less.
 */
export function attendanceOverview(): AttendanceOverviewResponseDto {
  const { notMarked: _, ...day } = todaySummary()
  const byGradeLevel = Object.fromEntries(
    SAMPLE.school.gradeLevels.map((g) => {
      const classes = SAMPLE.classes.filter((c) => c.gradeLevel === g)
      const total = classes.reduce((sum, c) => sum + c.size, 0)
      const recordedCount = classes.reduce((sum, c) => sum + (presentIn(c) === null ? 0 : c.size), 0)
      const present = classes.reduce((sum, c) => sum + (presentIn(c) ?? 0), 0)
      return [g, { total, present, absent: recordedCount - present, recordedCount, rate: recordedCount ? Math.round((present / recordedCount) * 1000) / 10 : 0 }]
    }),
  )
  const sections = SECTIONS.map((s) => {
    const { dto, class: c, lesson } = s
    const marked = dayOf(s)
    return {
      sectionId: dto.sectionId, sectionNumber: dto.sectionNumber, courseName: dto.courseName ?? '', studentCount: c.size, recordedCount: marked ? c.size : 0,
      ...(marked && { presentCount: marked.in, takenAt: at(TODAY, marked.savedAt) }),
      isComplete: !!marked, meetsToday: !lesson || lesson.meets.some(([d]) => d === weekdayOf(TODAY)), keepsDailyRegister: !lesson, expected: !lesson,
    }
  })
  return {
    isInstructionalDay: true,
    effectiveMode: 'daily_presence',
    todaySummary: { ...day, schoolId: SCHOOL, halfDay: 0, remote: 0, dayState: 'recorded', byGradeLevel },
    sectionCompletion: { totalSections: SAMPLE.classes.length, sectionsWithAttendance: SAMPLE.classes.filter((c) => presentIn(c) !== null).length, sections },
    trend: [],
    periodAverages: { last7Days: day.attendanceRate, last30Days: day.attendanceRate, academicYear: day.attendanceRate },
    atRiskStudents: [],
    totalAtRiskCount: 0,
    absenceBreakdown: { unexcused: day.absent, excused: 0, late: day.late, halfDay: 0, remote: 0 },
    dayOfWeekPattern: {},
  }
}

/** Every class with today's attendance, subject classes included, as the server answers; `teacherId` keeps the ones that person teaches. */
export function sectionsSummary(teacherId?: string): SectionsSummaryResponseDto {
  return {
    schoolId: SCHOOL,
    date: TODAY,
    termId: SAMPLE.year.terms.find((t) => TODAY >= t.startDate && TODAY <= t.endDate)?.id ?? null,
    isSchoolDay: true,
    items: SECTIONS.filter(({ dto }) => !teacherId || dto.primaryTeacherId === teacherId).map((s) => {
      const { dto, class: c } = s
      const marked = dayOf(s)
      return {
        sectionId: dto.sectionId, sectionName: c.name, sectionNumber: dto.sectionNumber, gradeLevel: c.gradeLevel,
        ...(dto.courseId && { courseId: dto.courseId, courseName: dto.courseName, courseCode: dto.courseCode }),
        ...(dto.primaryTeacherId && { primaryTeacherId: dto.primaryTeacherId, primaryTeacherName: dto.primaryTeacherName }),
        studentCount: c.size,
        attendance: marked ? { recordedCount: c.size, byStatus: marked.byStatus, state: 'complete' as const } : { recordedCount: 0, byStatus: {} as Record<string, number>, state: 'not_started' as const },
        gradebook: null,
      }
    }),
  }
}

/**
 * Today's absent students, as many as Today's absent figure: the ones a screen
 * names first, the rest from marked classes no screen draws student by student.
 */
function absentNames(): string[] {
  const named = [...new Set([...HOMEROOM_ROLL.absent, ...PERIOD_MARKS.flatMap((m) => m.absent)])]
  const drawn = new Set<string>([HOMEROOM_ROLL.classKey, ...PERIOD_MARKS.map((m) => m.classKey)])
  const rest = SAMPLE.classes
    .filter((c) => !drawn.has(c.key) && presentIn(c) !== null)
    .map((c) => ({ out: c.size - presentIn(c)!, names: studentsOf(c).map(name).filter((n) => !(n in LEFT_ON) && !named.includes(n)).reverse() }))
  // Each class's own number of absent first, then one more from each until the school's figure is met.
  const own = rest.flatMap((c) => c.names.slice(0, c.out))
  const more = rest.flatMap((c) => c.names.slice(c.out, c.out + 1))
  return [...named, ...own, ...more].slice(0, SAMPLE.attendanceToday.absent)
}

export function absences(): AttendanceListItemDto[] {
  const names = absentNames()
  const saved = at(TODAY, HOMEROOM_ROLL.savedAt)
  return names.map((n, i) => {
    const s = studentNamed(n)
    const [g] = sampleFamily(s.familyId).guardians
    return {
      attendanceId: relatedId(s.id, 'ad000000'), studentId: s.id, studentName: n, schoolId: SCHOOL, academicYearId: SAMPLE.year.id, date: TODAY, status: 'absent', attendanceType: 'daily',
      ...(i === 1 && { excuseReason: 'Fever, called in by a parent' }),
      guardianContact: { name: name(g), relationship: g.relation, phone: g.phone, source: 'guardian' },
      parentNotified: false, locationVerified: false, createdAt: saved, updatedAt: saved,
    }
  })
}

/** Today's late arrivals: the ones the drawn rolls name, then others who are in, up to the school's figure. */
export function lates(): AttendanceListItemDto[] {
  const out = new Set(absentNames())
  const named = [...new Set([HOMEROOM_ROLL, ...PERIOD_MARKS].flatMap((r) => Object.keys(r.late)))].filter((n) => !out.has(n))
  const rest = SAMPLE.classes.flatMap((c) => studentsOf(c).map(name)).filter((n) => !out.has(n) && !(n in LEFT_ON) && !named.includes(n))
  const saved = at(TODAY, HOMEROOM_ROLL.savedAt)
  return [...named, ...rest].slice(0, SAMPLE.attendanceToday.late).map((n) => {
    const s = studentNamed(n)
    return { attendanceId: relatedId(s.id, 'ae000000'), studentId: s.id, studentName: n, schoolId: SCHOOL, academicYearId: SAMPLE.year.id, date: TODAY, status: 'late', attendanceType: 'daily', parentNotified: false, locationVerified: false, createdAt: saved, updatedAt: saved }
  })
}

/** A class's saved marks today: Grade 8 B's homeroom and the two subject classes marked so far. No other class's are drawn student by student. */
export function sectionAttendance(s: SampleSection, day: string): SectionAttendanceResponseDto[] {
  const roll = s.lesson ? marksOf(s.lesson) : s.class.key === HOMEROOM_ROLL.classKey ? HOMEROOM_ROLL : undefined
  if (day !== TODAY || !roll) return []
  const late: Record<string, string> = roll.late
  const absent: readonly string[] = roll.absent
  const noMark: readonly string[] = 'noMark' in roll ? roll.noMark : []
  const saved = at(day, roll.savedAt)
  return studentsOf(s.class)
    .filter((x) => !noMark.includes(name(x)))
    .map((x) => ({
      sectionAttendanceId: relatedId(x.id, s.lesson ? `ac${s.dto.sectionId.slice(2, 8)}` : 'ab000000'), studentId: x.id, studentName: name(x), schoolId: SCHOOL, sectionId: s.dto.sectionId,
      ...(s.lesson && { courseName: s.lesson.subject }), academicYearId: SAMPLE.year.id, date: day,
      status: late[name(x)] ? ('late' as const) : absent.includes(name(x)) ? ('absent' as const) : ('present' as const),
      ...(late[name(x)] && { checkInTime: late[name(x)] }),
      parentNotified: false, createdAt: saved, updatedAt: saved, version: 1,
    }))
}

/** A classroom's days from `from` to `to`, as the range read answers: only the homeroom's earlier days are drawn. */
export function sectionAttendanceDays(s: SampleSection, from: string, to: string) {
  if (s.lesson || s.class.key !== HOMEROOM_ROLL.classKey) return []
  return EARLIER_ROLLS.filter((r) => r.date >= from && r.date <= to).map((r) => ({
    date: r.date,
    items: studentsOf(s.class).map((x): SectionAttendanceResponseDto => ({
      sectionAttendanceId: relatedId(x.id, `ab${r.date.slice(8)}0000`), studentId: x.id, studentName: name(x), schoolId: SCHOOL, sectionId: s.dto.sectionId, academicYearId: SAMPLE.year.id, date: r.date,
      status: r.absent.includes(name(x)) ? 'absent' : 'present', parentNotified: false, createdAt: at(r.date, r.savedAt), updatedAt: at(r.date, r.savedAt), version: 1,
    })),
  }))
}

// ── Staff ───────────────────────────────────────────────────────────────────

const listed = STAFF_LIST.map((d) => staffNamed(d.name))
/** Staff in the drawn order, then the rest as the data file lists them. */
export const staffInOrder: readonly SampleStaff[] = [...listed, ...SAMPLE.staff.filter((p) => !listed.includes(p))]

function leaveDto(id: string, staffId: string, words: string, over: Partial<LeaveRequestResponseDto> & Pick<LeaveRequestResponseDto, 'startDate' | 'endDate' | 'totalDays' | 'status' | 'createdAt'>): LeaveRequestResponseDto {
  return { leaveId: id, staffId, staffName: name(sampleStaff(staffId)), tenantId: TENANT, schoolId: SCHOOL, leaveType: LEAVE_KIND[words], durationType: 'full_day', updatedAt: over.createdAt, ...over }
}
/** The three away today, approved, the three requests waiting, and the three approved later in February. */
export const STAFF_LEAVE: readonly LeaveRequestResponseDto[] = [
  ...SAMPLE.staffAway.map((a) => {
    const morning = a.reason.endsWith('morning')
    return leaveDto(leaveIdOf(a.staffId), a.staffId, a.reason, {
      reason: a.reason, startDate: a.from, endDate: a.to, totalDays: morning ? 0.5 : daysBetween(a.from, a.to).filter(isSchoolDay).length, status: 'approved', approvedByName: SAMPLE.school.principal, createdAt: STAMP,
      // returnTime is proposed (edforge #2546): the morning off ends when Period 5 begins.
      ...(morning && { durationType: 'half_day_am', returnTime: '13:00' }),
    })
  }),
  ...SAMPLE.staffLeaveWaiting.map((l) => leaveDto(l.id, l.staffId, l.type, { startDate: l.from, endDate: l.to, totalDays: l.schoolDays, status: 'pending', createdAt: at(l.askedOn, '08:00') })),
  ...STAFF_LEAVE_AHEAD.map((l) => {
    const { id } = staffNamed(l.name)
    return leaveDto(leaveIdOf(id), id, l.type, { startDate: l.from, endDate: l.to, totalDays: daysBetween(l.from, l.to).filter(isSchoolDay).length, status: 'approved', approvedByName: SAMPLE.school.principal, createdAt: STAMP })
  }),
]
/**
 * The year's other leave the Staff profile and My leave draw for the four people the profile opens. The Leave
 * month does not draw it, so only a person's own read carries it, never the school's.
 */
export const STAFF_LEAVE_HISTORY: readonly (typeof STAFF_LEAVE)[number][] = Object.entries(PROFILES).flatMap(([who, p]) =>
  p.leave.map(([kind, from, to, days]) => {
    const staffId = staffNamed(who).id
    return leaveDto(relatedId(leaveIdOf(staffId), `a${from.replaceAll('-', '').slice(1)}`), staffId, kind, { startDate: from, endDate: to, totalDays: days, status: 'approved', approvedByName: SAMPLE.school.principal, createdAt: at(addDays(from, -14), '08:00') })
  }),
)
/** One person's own leave this year, as the server lists it: the latest ask first. */
export const ownLeave = (staffId: string): LeaveRequestResponseDto[] =>
  OWN_LEAVE.map((l, i) => {
    const approvedAt = 'approved' in l ? at(l.approved, '09:00') : undefined
    return leaveDto(relatedId(staffId, `0a1eaf0${i}`), staffId, l.type, {
      startDate: l.from, endDate: l.to, totalDays: daysBetween(l.from, l.to).filter(isSchoolDay).length, createdAt: at(l.asked, '08:00'),
      ...(approvedAt ? { status: 'approved', approvedByName: SAMPLE.school.principal, approvedAt, updatedAt: approvedAt } : { status: 'pending' }),
    })
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
export const staffLeaveBetween = (from: string, to: string, status?: string | null) => STAFF_LEAVE.filter((l) => l.startDate <= to && l.endDate >= from && (!status || l.status === status))

function studentLeaveDto(l: { id: string; studentId: string; type: string; from: string; to: string; days: number; askedAt: string }): StudentLeaveResponseDto {
  const family = SAMPLE.families.find((f) => f.studentIds.includes(l.studentId))!
  const reason = STUDENT_LEAVE_REASON[name(sampleStudent(l.studentId))]
  return {
    leaveId: l.id, schoolId: SCHOOL, studentId: l.studentId, fromDate: l.from, toDate: l.to, days: l.days, category: STUDENT_LEAVE_KIND[l.type], ...(reason && { reason }), status: 'pending',
    requestedVia: 'guardian', requestedBy: family.guardians[0].id, requestedAt: l.askedAt, version: 1,
  }
}
/** The five student leave requests waiting, and the two approved. */
export const STUDENT_LEAVE: readonly StudentLeaveResponseDto[] = [
  ...SAMPLE.studentLeaveWaiting.map((l) => studentLeaveDto({ ...l, days: l.schoolDays, askedAt: at(l.askedOn, STUDENT_LEAVE_ASKED[name(sampleStudent(l.studentId))] ?? '07:30') })),
  ...STUDENT_LEAVE_APPROVED.map((l): StudentLeaveResponseDto => {
    const { id } = studentNamed(l.name)
    const asked = studentLeaveDto({ ...l, id: relatedId(id, '1eaf0000'), studentId: id, days: daysBetween(l.from, l.to).filter(isSchoolDay).length, askedAt: STAMP })
    return { ...asked, status: 'approved', decidedBy: SAMPLE.personas.find((p) => p.id === 'principal')!.userId, decidedAt: STAMP, version: 2 }
  }),
]

/**
 * A child's leave that is already over, as the family's sheet draws it. Not part of
 * STUDENT_LEAVE: the queues list only what waits and what is coming.
 */
export const EARLIER_LEAVE: readonly StudentLeaveResponseDto[] = ((): StudentLeaveResponseDto[] => {
  const { id } = studentNamed('Ethan Carter')
  const asked = studentLeaveDto({ id: relatedId(id, '1eaf0001'), studentId: id, type: 'Sick', from: '2027-02-02', to: '2027-02-02', days: 1, askedAt: STAMP })
  return [{ ...asked, status: 'approved', decidedBy: SAMPLE.personas.find((p) => p.id === 'teacher')!.userId, decidedAt: STAMP, version: 2 }]
})()

/**
 * The leave queue as the server answers it: a leader reads the school, a teacher only their own students,
 * with the reason only on the ones they decide.
 */
export function studentLeaveQueue(view: 'leader' | 'teacher' | 'office', q: { status?: string | null; from?: string | null; to?: string | null } = {}): StudentLeaveResponseDto[] {
  const classOf = (l: StudentLeaveResponseDto) => SAMPLE.classes.find((c) => c.id === sampleStudent(l.studentId).classId)!.key
  const { decides, reads } = TEACHER_LEAVE_CLASSES
  return STUDENT_LEAVE.filter((l) => (!q.status || l.status === q.status) && l.fromDate <= (q.to ?? '9999') && l.toDate >= (q.from ?? ''))
    .filter((l) => view !== 'teacher' || classOf(l) === decides || classOf(l) === reads)
    .map((l) => (view === 'leader' || (view === 'teacher' && classOf(l) === decides) ? l : { ...l, reason: undefined }))
    .sort((a, b) => a.fromDate.localeCompare(b.fromDate) || a.leaveId.localeCompare(b.leaveId))
}

export function staffAttendanceDay(): StaffAttendanceDayDto {
  const out = new Set([...SAMPLE.staffAway.map((a) => a.staffId), ...SAMPLE.staffNotIn])
  const entries = SAMPLE.staff
    .filter((p) => !out.has(p.id))
    .map((p, i) => (STAFF_LATE[name(p)] ? { staffId: p.id, status: 'late' as const, checkIn: STAFF_LATE[name(p)] } : { staffId: p.id, status: 'present' as const, checkIn: PROFILES[name(p)]?.checkIn ?? `08:${String(10 + (i % 45)).padStart(2, '0')}` }))
  const by = SAMPLE.personas.find((p) => p.id === 'principal')!
  const onLeave = SAMPLE.staffAway.map((a) => ({ staffId: a.staffId, status: 'on_leave' as const }))
  return { schoolId: SCHOOL, date: TODAY, entries: [...entries, ...onLeave], markedBy: by.userId, markedByName: name(by), markedAt: at(TODAY, '09:20'), version: 3 }
}

export function staffSummary(): StaffSummaryDto {
  const dtos = SAMPLE.staff.map(staffDto)
  const byRole = (role: SampleStaff['role']) => ({ active: dtos.filter((p) => p.role === role).length, inactive: 0 })
  const none = dtos.filter((p) => p.accessStatus === 'none').length
  return {
    schoolId: SCHOOL,
    total: dtos.length,
    byEmploymentStatus: { active: dtos.length, on_leave: 0, suspended: 0, terminated: 0, retired: 0, resigned: 0 },
    byEmploymentType: { full_time: dtos.length, part_time: 0, contract: 0, temporary: 0, volunteer: 0 },
    byAccessStatus: { none, invited: 0, active: dtos.length - none, disabled: 0 },
    byAccessStatusScope: 'on_staff',
    byRole: {
      principal: byRole('principal'), vice_principal: byRole('vice_principal'), teacher: byRole('teacher'), counselor: byRole('counselor'), librarian: byRole('librarian'), nurse: byRole('nurse'),
      admin_staff: byRole('admin_staff'), support_staff: byRole('support_staff'), it_staff: byRole('it_staff'), substitute: byRole('substitute'), contractor: byRole('contractor'), transport_crew: byRole('transport_crew'),
    },
    awayToday: SAMPLE.staffAway.length,
    // As the server counts it: everyone without a present or late mark, the ones away included.
    notSignedInToday: SAMPLE.staffNotIn.length + SAMPLE.staffAway.length,
    leaveWaiting: SAMPLE.staffLeaveWaiting.length,
  }
}

/** When each person was last on EdForge. Someone with no login, or who never used it, is not in the answer. */
export function staffLastSeen(asOf: string = SAMPLE.now.iso): Array<{ userId: string; lastSeenAt: string }> {
  const seenOf = new Map([...STAFF_LIST, NOT_IN_YET].map((d) => [d.name, d.seen]))
  const now = Date.parse(asOf)
  const ago = (min: number) => new Date(now - min * 60_000 - 30_000).toISOString()
  return SAMPLE.staff.flatMap((p, i) => {
    const seen = seenOf.get(name(p)) ?? { minutes: 40 + (i % 20) }
    if (seen === 'never' || seen === 'noTime') return []
    const lastSeenAt = seen === 'now' ? ago(0) : 'minutes' in seen ? ago(seen.minutes) : 'today' in seen ? at(TODAY, seen.today) : at(addDays(TODAY, -1), seen.yesterday)
    return [{ userId: userIdOf(p), lastSeenAt }]
  })
}
