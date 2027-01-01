/**
 * The school's plan for one day (design: academics timetable/whole-school, CL-4):
 * classes down, periods across, and ink only where the plan is wrong.
 */
import { GRADE_LEVEL_OPTIONS } from '@aibrains/shared-types'
import type { TimetablePeriodDto } from '@edforge/types/scheduling'
import { plural } from '../../today/model/words'
import type { ClassOf } from './classes'

type ExceptionKind = 'exam' | 'no' | 'two' | 'room'

interface Teacher {
  id: string
  name: string | null
}

export interface Lesson {
  sectionId: string
  /** Every subject the class has then: "Computer / Optional Maths" where it splits. */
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

/** One teacher down for two or more different lessons in one period. */
export interface Clash {
  staffId: string
  name: string | null
  /** Index into the day's periods. */
  period: number
  places: { subject: string; classes: string[] }[]
}

export interface DayPlan {
  clashes: Clash[]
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
const short = (name: string) => name.replace(/^Grade /, '').replace(/^Kindergarten\b/, 'K')
export const gradeOf = (name: string) => short(name).split(' ')[0]
/** The catalogue's order, early years first; "K" as the sample school writes it sorts before them all. */
const rank = (grade: string) => {
  const i = GRADE_LEVEL_OPTIONS.findIndex((o) => o.value === grade)
  return i >= 0 ? i : grade === 'K' ? -1 : GRADE_LEVEL_OPTIONS.length
}
const byClass = (a: ClassOf, b: ClassOf) => rank(a.grade) - rank(b.grade) || a.name.localeCompare(b.name, undefined, { numeric: true })
/** A cell's word for a subject: "Compulsory English (HMG)" reads "English"; the full name is in the quick look. */
export const shortSubject = (subject: string) => subject.replace(/^Compulsory\s+/i, '').replace(/\s*\([^)]*\)/g, '') || subject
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

/**
 * A teacher is in two places when a period has them down for lessons that are not one lesson. One
 * lesson recorded twice (the same subject to the same class, or to classes together in one room) is one place.
 */
function clashesIn(day: readonly TimetablePeriodDto[], periods: readonly Period[], classOfRow: (p: TimetablePeriodDto) => ClassOf, names: ReadonlyMap<string, string>): Clash[] {
  type Item = { cls: string; subject: string; room: string | null }
  return periods.flatMap((period, index) => {
    const taught = new Map<string, Item[][]>()
    for (const p of day) {
      if (p.classPeriodId !== period.id) continue
      const item: Item = { cls: classOfRow(p).name, subject: p.courseName ?? p.sectionName, room: p.room }
      for (const t of teachersOf(p)) {
        const places = taught.get(t.id) ?? []
        const same = places.find((place) => place.some((x) => x.subject === item.subject && (x.cls === item.cls || (!!x.room && x.room === item.room))))
        if (same) same.push(item)
        else places.push([item])
        taught.set(t.id, places)
      }
    }
    return [...taught]
      .filter(([, places]) => places.length > 1)
      .map(([staffId, places]): Clash => ({
        staffId,
        name: names.get(staffId) ?? null,
        period: index,
        places: places.map((place) => ({ subject: place[0].subject, classes: [...new Set(place.map((x) => x.cls))] })),
      }))
  })
}

export function dayPlan(
  day: readonly TimetablePeriodDto[],
  breaks: readonly Break[] = [],
  sittings: readonly Sitting[] = [],
  classes_: ReadonlyMap<string, ClassOf> = new Map(),
): DayPlan {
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

  const classOfRow = (p: TimetablePeriodDto): ClassOf => classes_.get(p.sectionId) ?? { name: short(p.sectionName), grade: gradeOf(p.sectionName) }
  // A day names only the teacher of record on each classroom: a name read anywhere serves everywhere.
  const names = new Map<string, string>()
  for (const p of day) for (const t of teachersOf(p)) if (t.name) names.set(t.id, t.name)
  const clashes = clashesIn(day, periods, classOfRow, names)

  const rows = [...new Map(day.map((p) => [classOfRow(p).name, classOfRow(p)])).values()].sort(byClass)
  const classes = rows.map(({ name, grade }): ClassRow => {
    const own = day.filter((p) => classOfRow(p).name === name)
    const home = ownRoom(own)
    return {
      name,
      grade,
      lessons: periods.map((period, index) => {
        const here = own.filter((p) => p.classPeriodId === period.id)
        if (!here.length) return null
        const subjects = new Map<string, TimetablePeriodDto[]>()
        for (const p of here) {
          const subject = p.courseName ?? p.sectionName
          subjects.set(subject, [...(subjects.get(subject) ?? []), p])
        }
        const teachers = [...new Set(here.flatMap((p) => teachersOf(p).map((t) => t.id)))].map((id) => ({ id, name: names.get(id) ?? null }))
        const untaught = [...subjects.values()].find((same) => same.every((p) => !teachersOf(p).length))
        const twice = clashes.find((c) => c.period === index && teachers.some((t) => t.id === c.staffId) && c.places.some((x) => x.classes.includes(name)))
        const moved = home ? here.find((p) => p.room && p.room !== home)?.room : undefined
        const exception: Lesson['exception'] = sittings.some((x) => x.grades.includes(grade) && takes(x, period))
          ? { kind: 'exam', word: 'Exam' }
          : untaught
            ? { kind: 'no', word: 'No teacher' }
            : twice
              ? { kind: 'two', word: `${twice.name ? first(twice.name) : 'Teacher'} in ${twice.places.length} places` }
              : moved
                ? { kind: 'room', word: moved }
                : undefined
        return {
          sectionId: (untaught?.[0] ?? here[0]).sectionId,
          subject: [...subjects.keys()].sort().join(' / '),
          room: moved ?? here.find((p) => p.room)?.room ?? null,
          teachers,
          exception,
        }
      }),
    }
  })

  return { periods, lunch: lunchIn(periods, breaks), classes, clashes }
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
  return { periods, lunch: lunchIn(periods, breaks), classes: [], clashes: [] }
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

export const clashCount = (n: number) => plural(n, 'teacher clash', 'teacher clashes')

/** "Wednesdays: 26 classes, 208 lessons. 1 has no teacher, … Every other lesson is as planned." */
export function daySentence(plan: DayPlan, weekday: string): string {
  const lessons = plan.classes.reduce((n, c) => n + c.lessons.filter(Boolean).length, 0)
  const lead = `${weekday}s: ${plural(plan.classes.length, 'class', 'classes')}, ${plural(lessons, 'lesson')}`
  const parts: string[] = []
  const none = found(plan, 'no')
  if (none.length) parts.push(`${none.length} ${none.length === 1 ? 'has' : 'have'} no teacher`)
  const [clash] = plan.clashes
  if (plan.clashes.length === 1) parts.push(`${clash.name ?? 'A teacher'} is in two places in Period ${plan.periods[clash.period].number}`)
  else if (clash) parts.push(clashCount(plan.clashes.length))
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
  // A clash in lessons that all give way to a paper is no clash that day.
  const sat = (name: string) => plan.classes.some((c) => c.name === name && c.lessons[index]?.exception?.kind === 'exam')
  const two = plan.clashes.filter((c) => c.period === index && !c.places.every((p) => p.classes.every(sat))).length
  const moved = count('room')
  const sitting = count('exam')
  const bits = [
    sitting ? `${sitting} sitting the exam` : '',
    none ? `${none} without a teacher` : '',
    two > 1 ? clashCount(two) : two ? 'a teacher in 2 places' : '',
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
