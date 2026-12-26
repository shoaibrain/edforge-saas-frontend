/**
 * The school's plan for one day (design: academics timetable/whole-school, CL-4):
 * classes down, periods across, and ink only where the plan is wrong.
 */
import type { TimetablePeriodDto } from '@edforge/types/scheduling'
import { plural } from '../../today/model/words'

type ExceptionKind = 'exam' | 'no' | 'two' | 'room'

interface Teacher {
  id: string
  name: string | null
}

export interface Lesson {
  sectionId: string
  subject: string
  room: string | null
  teachers: Teacher[]
  exception?: { kind: ExceptionKind; word: string }
}

export interface Period {
  id: string
  number: number
  start: string | null
  end: string | null
}

interface ClassRow {
  name: string
  /** "8" of "8 B": rows are ruled between grades. */
  grade: string
  lessons: (Lesson | null)[]
}

export interface DayPlan {
  periods: Period[]
  /** The period lunch follows (its index), and when it starts. */
  lunch: { after: number; start: string; end: string } | null
  classes: ClassRow[]
}

export interface Break {
  start: string
  end: string
}

/** One paper: who sits it and when. */
export interface Sitting {
  date: string
  grades: readonly string[]
  start: string
  end: string | null
  subject: string
}

const minutesOf = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))

/** A paper takes a period's place when it covers half of it or more. A paper with no end takes the period it starts in. */
export function takes(paper: Pick<Sitting, 'start' | 'end'>, period: Period): boolean {
  if (!period.start || !period.end) return false
  const [from, to] = [minutesOf(period.start), minutesOf(period.end)]
  const start = minutesOf(paper.start)
  const end = paper.end ? minutesOf(paper.end) : to
  return Math.min(end, to) - Math.max(start, from) >= (to - from) / 2
}

const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null)
/** "Grade 8 B" reads "8 B" on the wall, and Kindergarten "K". */
const short = (name: string) => name.replace(/^Grade /, '').replace(/^Kindergarten$/, 'K')
export const gradeOf = (name: string) => short(name).split(' ')[0]
/** Kindergarten and the years before it sort ahead of Grade 1. */
const rank = (grade: string) => (/^\d+$/.test(grade) ? Number(grade) : 0)
const byClass = (a: string, b: string) => rank(gradeOf(a)) - rank(gradeOf(b)) || short(a).localeCompare(short(b), undefined, { numeric: true })
const first = (name: string) => name.split(' ')[0]

/** Who takes the lesson that day: the substitute where one does, else the section's teachers. */
function teachersOf(p: TimetablePeriodDto): Teacher[] {
  if (p.cover) return [{ id: p.cover.substituteStaffId, name: p.cover.substituteName ?? null }]
  return p.staff.map((s) => ({ id: s.staffId, name: s.name ?? null }))
}

/** The room a class is in most of the day; a lesson elsewhere is a room change. */
function ownRoom(periods: readonly TimetablePeriodDto[]): string | null {
  const count = new Map<string, number>()
  for (const p of periods) if (p.room) count.set(p.room, (count.get(p.room) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export function dayPlan(day: readonly TimetablePeriodDto[], breaks: readonly Break[] = [], sittings: readonly Sitting[] = []): DayPlan {
  const periods = [...new Map(day.map((p) => [p.classPeriodId, p])).values()]
    .sort((a, b) => a.order - b.order || (a.startTime ?? '').localeCompare(b.startTime ?? ''))
    .map(
      (p, i): Period => ({
        id: p.classPeriodId,
        number: i + 1,
        start: hhmm(p.startTime),
        end: hhmm(p.endTime),
      }),
    )

  // A teacher named in two classes of one period can only be in one of them.
  const places = new Map<string, number>()
  const key = (periodId: string, staffId: string) => `${periodId}:${staffId}`
  for (const p of day) for (const t of teachersOf(p)) places.set(key(p.classPeriodId, t.id), (places.get(key(p.classPeriodId, t.id)) ?? 0) + 1)

  const names = [...new Set(day.map((p) => p.sectionName))].sort(byClass)
  const classes = names.map((name): ClassRow => {
    const own = day.filter((p) => p.sectionName === name)
    const home = ownRoom(own)
    return {
      name: short(name),
      grade: gradeOf(name),
      lessons: periods.map((period) => {
        const p = own.find((x) => x.classPeriodId === period.id)
        if (!p) return null
        const teachers = teachersOf(p)
        const twice = teachers.find((t) => (places.get(key(period.id, t.id)) ?? 0) > 1)
        const exception: Lesson['exception'] = sittings.some((x) => x.grades.includes(gradeOf(name)) && takes(x, period))
          ? { kind: 'exam', word: 'Exam' }
          : teachers.length === 0
            ? { kind: 'no', word: 'No teacher' }
            : twice
              ? {
                  kind: 'two',
                  word: `${twice.name ? first(twice.name) : 'Teacher'} in ${places.get(key(period.id, twice.id))} places`,
                }
              : p.room && home && p.room !== home
                ? { kind: 'room', word: p.room }
                : undefined
        return {
          sectionId: p.sectionId,
          subject: p.courseName ?? name,
          room: p.room,
          teachers,
          exception,
        }
      }),
    }
  })

  return { periods, lunch: lunchIn(periods, breaks), classes }
}

function lunchIn(periods: readonly Period[], breaks: readonly Break[]): DayPlan['lunch'] {
  for (const b of breaks) {
    const after = periods.filter((p) => p.end !== null && p.end <= b.start).length - 1
    if (after >= 0 && after < periods.length - 1) return { after, start: b.start.slice(0, 5), end: b.end.slice(0, 5) }
  }
  return null
}

interface Bell {
  periodId: string
  startTime: string
  endTime: string
  periodType?: string
  periodSet?: string
}

const BREAKS = ['lunch', 'recess', 'passing']

/** The school day's periods for one teacher's week, from the bells: a teacher reads no one else's lessons. */
export function bellShape(bells: readonly Bell[], mine: readonly { classPeriodId: string }[]): DayPlan {
  const taught = new Set(mine.map((p) => p.classPeriodId))
  // A school with more than one set of bells shows the set the teacher is in.
  const sets = new Set(bells.filter((b) => taught.has(b.periodId)).map((b) => b.periodSet))
  const own = bells.filter((b) => !sets.size || sets.has(b.periodSet))
  const periods = own
    .filter((b) => taught.has(b.periodId) || !BREAKS.includes(b.periodType ?? ''))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((b, i): Period => ({ id: b.periodId, number: i + 1, start: hhmm(b.startTime), end: hhmm(b.endTime) }))
  const breaks = own.filter((b) => b.periodType === 'lunch').map((b) => ({ start: b.startTime, end: b.endTime }))
  return { periods, lunch: lunchIn(periods, breaks), classes: [] }
}

const found = (plan: DayPlan, kind: ExceptionKind) =>
  plan.classes.flatMap((c) => c.lessons.flatMap((l, i) => (l?.exception?.kind === kind ? [{ cls: c.name, period: plan.periods[i], lesson: l }] : [])))

const andList = (parts: string[]) =>
  parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')}${parts.length > 2 ? ',' : ''} and ${parts.at(-1)}`

/** "the lab" after "Science in", not "Science in Science lab". */
function roomWords({ subject, room }: { subject: string; room: string | null }): string {
  const prefix = `${subject} `.toLowerCase()
  return room?.toLowerCase().startsWith(prefix) ? `the ${room.slice(prefix.length)}` : `${room}`
}

/** "Wednesdays: 26 classes, 208 lessons. 1 has no teacher, … Every other lesson is as planned." */
export function daySentence(plan: DayPlan, weekday: string): string {
  const lessons = plan.classes.reduce((n, c) => n + c.lessons.filter(Boolean).length, 0)
  const lead = `${weekday}s: ${plural(plan.classes.length, 'class', 'classes')}, ${plural(lessons, 'lesson')}`
  const parts: string[] = []
  const none = found(plan, 'no')
  if (none.length) parts.push(`${none.length} ${none.length === 1 ? 'has' : 'have'} no teacher`)
  const twice = new Map<string, string>()
  for (const x of found(plan, 'two')) {
    for (const t of x.lesson.teachers) twice.set(`${t.id}:${x.period.number}`, `${t.name ?? 'A teacher'} is in two places in Period ${x.period.number}`)
  }
  parts.push(...twice.values())
  const moved = found(plan, 'room')
  if (moved.length === 1) parts.push(`${moved[0].cls} has ${moved[0].lesson.subject} in ${roomWords(moved[0].lesson)}`)
  else if (moved.length) parts.push(`${moved.length} lessons are in another room`)
  if (!parts.length) return `${lead}, all as planned.`
  const said = andList(parts)
  return `${lead}. ${said[0].toUpperCase()}${said.slice(1)}. Every other lesson is as planned.`
}

const clockOf = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

const span = (values: number[]) => (values.length > 1 ? `${values[0]} to ${values[values.length - 1]}` : `${values[0]}`)

/** "Friday, Feb 12: Winter term exams begin. Grades 9 to 12 sit English at 10:00 AM in place of Periods 2 to 4, …" */
export function examSentence(sittings: readonly Sitting[], plan: DayPlan, lead: string, exam: { name: string; first: boolean }): string {
  const groups = new Map<string, { start: string; end: string | null; subject: string; grades: Set<string> }>()
  for (const s of sittings) {
    const key = `${s.start} ${s.subject}`
    const group = groups.get(key) ?? { ...s, grades: new Set<string>() }
    s.grades.forEach((g) => group.grades.add(g))
    groups.set(key, group)
  }
  const parts = [...groups.values()]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((g) => {
      const grades = [...g.grades].map(Number).sort((a, b) => a - b)
      const periods = plan.periods.filter((p) => takes(g, p)).map((p) => p.number)
      const place = periods.length ? ` in place of ${periods.length > 1 ? 'Periods' : 'Period'} ${span(periods)}` : ''
      return `${grades.length > 1 ? 'Grades' : 'Grade'} ${span(grades)} sit ${g.subject} at ${clockOf(g.start)}${place}`
    })
  // The name is the school's own: "exams" begin, a "test" begins.
  const verb = `${exam.first ? 'begin' : 'continue'}${/s$/i.test(exam.name.trim()) ? '' : 's'}`
  return `${lead}: ${exam.name} ${verb}. ${parts.length === 2 ? parts.join(', and ') : andList(parts)}. Every other lesson is as planned.`
}

/** A phone's period row: how many classes, and what is wrong in it. */
export function periodLine(plan: DayPlan, index: number): { text: string; warn: boolean } {
  const lessons = plan.classes.flatMap((c) => c.lessons[index] ?? [])
  const count = (kind: ExceptionKind) => lessons.filter((l) => l.exception?.kind === kind).length
  const none = count('no')
  const two = count('two')
  const moved = count('room')
  const sitting = count('exam')
  const bits = [
    sitting ? `${sitting} sitting the exam` : '',
    none ? `${none} without a teacher` : '',
    two ? 'a teacher in 2 places' : '',
    moved ? `${moved} in another room` : '',
  ].filter(Boolean)
  return {
    text: [plural(lessons.length, 'class', 'classes'), ...bits].join(', '),
    warn: none > 0 || two > 0,
  }
}

/** Whether Find picks this lesson: by its class, a teacher or the room. */
export function findsLesson(query: string, cls: string, lesson: Lesson): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return false
  return [cls, lesson.room ?? '', ...lesson.teachers.map((t) => t.name ?? '')].some((v) => (q === cls.toLowerCase() ? v === cls : v.toLowerCase().includes(q)))
}

/** A section's class as the wall writes it. */
export const className = short
