/**
 * The school's timetable for one day, in the shapes the day and the wall draw.
 * The server knows whose lesson has no teacher, who covers, and whether a
 * class's attendance is in; it does not know a class that is somewhere else.
 */
import type { SectionTimetableResponseDto } from '@aibrains/shared-types'
import { minutesOf } from '@edforge/date-utils'
import type { ClassLesson, LessonMark, LessonMarkType, WallClass } from '@edforge/ui'

type Period = SectionTimetableResponseDto['periods'][number]

export interface SchoolLesson extends ClassLesson {
  className: string
  start: number
  end: number
  room?: string
  periodName: string
  /** Null when the server could not say. */
  attendance: boolean | null
  /** Who is away, when nobody stands in. */
  absent?: string
}

const teacherOf = ({ staff }: Period) => (staff.find((each) => each.role === 'primary') ?? staff[0])?.name ?? ''
const firstName = (name: string) => name.split(' ')[0]!

/** `now` is in minutes from midnight; a day that is over is Infinity, one still to come -Infinity. */
export function schoolLessons({ periods }: Pick<SectionTimetableResponseDto, 'periods'>, now: number): SchoolLesson[] {
  // Attendance is taken once a day for a class, so only its first lesson can be the one not marked.
  const first = new Map<string, number>()
  for (const { sectionId, startTime } of periods) {
    if (!startTime) continue
    const start = minutesOf(startTime)
    if (start < (first.get(sectionId) ?? Infinity)) first.set(sectionId, start)
  }
  return periods.flatMap((period): SchoolLesson[] => {
    const { startTime, endTime, cover, coverNeeded } = period
    if (!startTime || !endTime) return []
    const start = minutesOf(startTime)
    const end = minutesOf(endTime)
    const own = teacherOf(period)
    const covering = cover?.substituteName
    const teacher = covering ?? own
    const late = period.attendanceTaken === false && end <= now && first.get(period.sectionId) === start
    const mark: LessonMarkType | undefined = coverNeeded ? 'noTeacher' : cover ? 'covered' : late ? 'notMarked' : undefined
    const absent = coverNeeded?.absentName
    return [
      {
        class: period.sectionId,
        className: period.sectionName,
        period: period.classPeriodId,
        periodName: period.periodName ?? '',
        subject: period.courseName ?? '',
        teacher,
        ...(teacher && { teacherShort: firstName(teacher) }),
        ...(mark && { mark }),
        ...(absent && { absent, note: `${absent} is on leave` }),
        ...(cover && own && own !== teacher && { coveringFor: own }),
        ...(period.room && { room: period.room }),
        start,
        end,
        attendance: period.attendanceTaken,
      },
    ]
  })
}

export function lessonMarks(lessons: readonly SchoolLesson[]): LessonMark[] {
  return lessons.flatMap(({ mark, className, period, subject, teacher, note }): LessonMark[] => {
    if (!mark) return []
    const who = mark === 'noTeacher' ? note : mark === 'covered' ? teacher : undefined
    return [{ type: mark, className, period, ...(subject && { subject }), ...(who && { who }) }]
  })
}

/** How many classes have a lesson in each period. */
export function classesPerPeriod(lessons: readonly SchoolLesson[]): Record<string, number> {
  const each = new Map<string, Set<string>>()
  for (const lesson of lessons) each.set(lesson.period, (each.get(lesson.period) ?? new Set()).add(lesson.class))
  return Object.fromEntries([...each].map(([period, classes]) => [period, classes.size]))
}

/** "6 A" for "Grade 6 A"; a grade with one class keeps its whole name. */
const edgeLabel = (name: string) => (/^Grade \S+ \S/.test(name) ? name.slice('Grade '.length) : name === 'Kindergarten' ? 'K' : name)

/**
 * The wall's rows in the school's own order of grades. A grade of several
 * classes is a group; grades of one class each stand together.
 */
export function wallClasses(lessons: readonly SchoolLesson[], gradeOf: ReadonlyMap<string, string>, grades: readonly string[]): WallClass[] {
  const names = new Map(lessons.map((lesson) => [lesson.class, lesson.className]))
  const place = (id: string) => {
    const at = grades.indexOf(gradeOf.get(id) ?? '')
    return at < 0 ? grades.length : at
  }
  const byName = new Intl.Collator('en-US', { numeric: true })
  const ordered = [...names].sort(([a, one], [b, two]) => place(a) - place(b) || byName.compare(one, two))
  const size = new Map<string, number>()
  const gradeName = (id: string, name: string) => gradeOf.get(id) ?? /^Grade \S+/.exec(name)?.[0] ?? name
  for (const [id, name] of ordered) size.set(gradeName(id, name), (size.get(gradeName(id, name)) ?? 0) + 1)
  return ordered.map(([id, name]) => {
    const grade = gradeName(id, name)
    return { id, name, label: edgeLabel(name), group: size.get(grade)! > 1 ? grade : 'single' }
  })
}
