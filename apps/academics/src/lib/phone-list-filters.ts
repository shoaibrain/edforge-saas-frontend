/**
 * The filter groups of the Academics phone lists (#756 §6.5, P4 #762). One
 * declaration per list feeds the sheet, the chips, the rows and the live
 * count, so "Show N results" is what the list then shows. OR within a group,
 * AND across groups (`applyFilters`).
 *
 * What the API cannot answer yet is left out rather than faked:
 * - Students › Class runs on the server's one `gradeLevel`, so it is by
 *   grade and one at a time; Students › Status runs on its one `status`
 *   (Suspended, All; Active by default). Absent today, Fee overdue and Back
 *   today need per-student parameters the list endpoint lacks.
 * - A teacher's Students (A6) lists their classes' rosters, so Class is each
 *   class and Status is Absent today, from the classes' marks for today.
 *   Back today needs the day a student was last away.
 * - Classes (teacher) › Needs › Marks left needs a per-classroom marks count.
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { FilterGroup, FilterValue } from '@edforge/ui'

type T = (key: string, options?: Record<string, unknown>) => string

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------

export interface StudentLike {
  currentGradeLevel?: string | null
  status?: string
}

/**
 * The Status choices the list endpoint can answer with its one `status`:
 * Suspended, and All (no status). Active is the default and has no chip.
 * Left spans four statuses (inactive, withdrawn, transferred, graduated), so
 * it waits for the endpoint to take more than one.
 */
const STUDENT_STATUSES = ['suspended', 'all'] as const

/** With the multi-status and register reads (edforge#1770, acadPhoneReads): Left spans four statuses; Absent and Back today read today's register. */
const STUDENT_READ_STATUSES = ['left', 'absentToday', 'backToday'] as const
const LEFT_STATUSES = ['inactive', 'withdrawn', 'transferred', 'graduated'] as const

/** Class: the school's grades, one at a time · Status (the list filters on the server). */
export function studentGroups(t: T, grades: readonly string[], gradeLabel: (code: string) => string, phoneReads = false): FilterGroup<StudentLike>[] {
  return [
    {
      id: 'class',
      label: t('phoneLists.students.class'),
      type: 'single',
      options: grades.map((g) => ({ value: g, label: gradeLabel(g) })),
      match: (s, grade) => (s.currentGradeLevel ?? '') === grade,
    },
    {
      id: 'status',
      label: t('phoneLists.students.status'),
      type: 'single',
      options: [
        ...STUDENT_STATUSES.map((v) => ({ value: v, label: t(`school.students.status.${v}`) })),
        ...(phoneReads
          ? [
              { value: 'left', label: t('school.students.status.left') },
              { value: 'absentToday', label: t('phoneLists.students.absentToday') },
              { value: 'backToday', label: t('phoneLists.students.backToday') },
            ]
          : []),
      ],
      match: (s, status) => status === 'all' || s.status === status || (status === 'left' && (LEFT_STATUSES as readonly string[]).includes(s.status ?? '')) || status === 'absentToday' || status === 'backToday',
    },
  ]
}

/** The Status a legacy `?status=` link asks for, as the phone's filter value; Active and the rest are the default. */
export function legacyStudentStatus(status: string | undefined): string | undefined {
  return (STUDENT_STATUSES as readonly string[]).includes(status ?? '') ? status : undefined
}

/** The server parameters a Students value asks for: the school's active students unless Status says otherwise. */
export function studentServerFilters(value: Readonly<FilterValue>, phoneReads = false): { gradeLevel?: string; status?: 'active' | 'suspended'; statuses?: readonly string[]; absentToday?: boolean; backToday?: boolean } {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const grade = one(value.class)
  const status = one(value.status)
  const read = phoneReads && (STUDENT_READ_STATUSES as readonly string[]).includes(status ?? '') ? status : undefined
  return {
    ...(grade ? { gradeLevel: grade } : {}),
    ...(read === 'left'
      ? { statuses: LEFT_STATUSES }
      : status === 'all'
        ? {}
        : { status: status === 'suspended' ? 'suspended' : 'active' }),
    ...(read === 'absentToday' ? { absentToday: true } : {}),
    ...(read === 'backToday' ? { backToday: true } : {}),
  }
}

export interface TaughtStudentLike {
  classId: string
  absent: boolean
}

/** A teacher's Students: Class (each of their classes) · Status (Absent today, once a class has marks today). */
export function teacherStudentGroups(t: T, classes: ReadonlyArray<{ id: string; label: string }>, marksToday: boolean): FilterGroup<TaughtStudentLike>[] {
  return [
    {
      id: 'class',
      label: t('phoneLists.students.class'),
      options: classes.map((c) => ({ value: c.id, label: c.label })),
      match: (s, id) => s.classId === id,
    },
    {
      id: 'status',
      label: t('phoneLists.students.status'),
      options: marksToday ? [{ value: 'absent', label: t('phoneLists.students.absentToday') }] : [],
      match: (s) => s.absent,
    },
  ]
}

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

export interface ClassRowLike {
  grade: string
  /** Students marked today; null while the day's overview is unknown. */
  recorded: number | null
  /** Meets on the school's today (see `whenItMeets`). */
  meetsToday: boolean
  /** Meets on a later day this week. */
  meetsLater: boolean
  /** Due to take attendance today (the server's register policy); `meetsToday` when not given. */
  due?: boolean
}

/**
 * A classroom's timetable days (0 Sunday to 6 Saturday): the days of its
 * weekly meetings. A classroom saved with one period and no days meets in it
 * on every school day, as the classroom page reads it (`meetingsOf`). With
 * neither, its timetable is unset: it meets on no day the phone can name.
 */
export function timetableDays(
  section: { meetings?: ReadonlyArray<{ dayOfWeek: number }> | null; classPeriodId?: string | null },
  schoolDays: readonly number[],
): number[] {
  if (section.meetings?.length) return [...new Set(section.meetings.map((m) => m.dayOfWeek))].sort((a, b) => a - b)
  return section.classPeriodId ? [...schoolDays] : []
}

/** Whether a classroom with these timetable days (`timetableDays`) meets on the school's weekday, and later this week. */
export function whenItMeets(days: readonly number[], weekday: number): Pick<ClassRowLike, 'meetsToday' | 'meetsLater'> {
  return { meetsToday: days.includes(weekday), meetsLater: days.some((d) => d > weekday) }
}

/** No one has marked a classroom due today. */
const notTaken = (r: ClassRowLike) => r.recorded === 0 && (r.due ?? r.meetsToday)
const taken = (r: ClassRowLike) => (r.recorded ?? 0) > 0

/** Admin and principal: Attendance (Not taken, Taken) · Grade. */
export function classLeadGroups(t: T, rows: readonly ClassRowLike[], grades: readonly string[], gradeLabel: (code: string) => string): FilterGroup<ClassRowLike>[] {
  const known = rows.some((r) => r.recorded !== null)
  return [
    {
      id: 'attendance',
      label: t('phoneLists.classes.attendance'),
      options: known
        ? [
            { value: 'not', label: t('phoneLists.classes.notTaken') },
            { value: 'taken', label: t('phoneLists.classes.taken') },
          ]
        : [],
      match: (r, o) => (o === 'not' ? notTaken(r) : taken(r)),
    },
    {
      id: 'grade',
      label: t('phoneLists.classes.grade'),
      options: grades.length > 1 ? grades.map((g) => ({ value: g, label: gradeLabel(g) })) : [],
      match: (r, g) => r.grade === g,
    },
  ]
}

/**
 * Teacher: When (Today, Rest of the week) · Needs (Attendance not taken).
 * Upright (`byGroup`, board A5) When follows the list's two groups: Rest of
 * the week is every class that does not meet today (`classesLater`), so a
 * class that meets every day is under Today and only there. On its side the
 * list has no such groups, and Rest of the week is a class meeting on a
 * later day.
 */
export function classTeacherGroups(t: T, rows: readonly ClassRowLike[], byGroup = false): FilterGroup<ClassRowLike>[] {
  const known = rows.some((r) => r.recorded !== null)
  return [
    {
      id: 'when',
      label: t('phoneLists.classes.when'),
      options: [
        { value: 'today', label: t('phoneLists.classes.today') },
        { value: 'week', label: t('phoneLists.classes.restOfWeek') },
      ],
      match: (r, o) => (o === 'today' ? r.meetsToday : byGroup ? !r.meetsToday : r.meetsLater),
    },
    {
      id: 'needs',
      label: t('phoneLists.classes.needs'),
      options: known ? [{ value: 'attendance', label: t('phoneLists.classes.attendanceNotTaken') }] : [],
      match: notTaken,
    },
  ]
}

// ---------------------------------------------------------------------------
// Exams
// ---------------------------------------------------------------------------

/** Each stage's exam status: one status per row (E-2). Drafts and scheduled exams are in no stage yet. */
const STAGE: Record<string, ExamResponseDto['status']> = { ready: 'closed', marking: 'in_progress', published: 'published' }

/** Stage (Ready to publish, Entering marks, Published) · Grade. */
export function examGroups(
  t: T,
  exams: readonly Pick<ExamResponseDto, 'gradeLevels'>[],
  gradeOrder: readonly string[],
  gradeLabel: (code: string) => string,
): FilterGroup<Pick<ExamResponseDto, 'status' | 'gradeLevels'>>[] {
  const rank = (g: string) => {
    const i = gradeOrder.indexOf(g)
    return i === -1 ? Number.MAX_SAFE_INTEGER : i
  }
  const grades = [...new Set(exams.flatMap((e) => e.gradeLevels ?? []))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, undefined, { numeric: true }))
  return [
    {
      id: 'stage',
      label: t('phoneLists.exams.stage'),
      options: [
        { value: 'ready', label: t('phoneLists.exams.ready') },
        { value: 'marking', label: t('phoneLists.exams.marking') },
        { value: 'published', label: t('phoneLists.exams.published') },
      ],
      match: (e, stage) => e.status === STAGE[stage],
    },
    {
      id: 'grade',
      label: t('phoneLists.exams.grade'),
      options: grades.length > 1 ? grades.map((g) => ({ value: g, label: gradeLabel(g) })) : [],
      match: (e, g) => (e.gradeLevels ?? []).includes(g),
    },
  ]
}
