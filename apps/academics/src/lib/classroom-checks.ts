/**
 * The summary rail's check list for the classroom pages, worked out in the
 * browser from the draft and the school's loaded classrooms. Returns i18n keys
 * under `classrooms.page.checks` so it can be tested without translations.
 *
 * `CLASSROOM_PENDING` lists everything the pages wait on from the backend
 * (Platform Core epic); wiring the pages later starts from this map.
 */
import { backendPending, type PendingEndpoint } from './backend-pending'
import {
  TEACHER_LOAD_LIMIT,
  busyCells,
  capacityIssues,
  clashesIn,
  classroomTakingIdentifier,
  duplicateStaff,
  identifiersInUse,
  meetingsVsCourse,
  suggestIdentifier,
  teacherLoad,
  yearTakesClassrooms,
  type BusyCell,
  type ClassroomDraft,
  type Meeting,
  type SectionLike,
} from './classroom-rules'

export type CheckStatus = 'ok' | 'warn' | 'error' | 'pending'

export interface ClassroomCheck {
  id: string
  status: CheckStatus
  key: string
  values?: Record<string, string>
}

export interface ClassroomFormDraft {
  courseId?: string
  academicYearId?: string
  termId?: string
  sectionNumber?: string
  primaryTeacherId?: string
  coTeacherIds?: string[]
  locationId?: string
  maxEnrollment?: number | string
  meetings: Meeting[]
}

export interface ClassroomCheckInput {
  mode: 'create' | 'edit'
  draft: ClassroomFormDraft
  /** The school's classrooms for the year, as loaded (the server check comes later). */
  sections: readonly SectionLike[]
  /** The school's working days, in week order. */
  schoolDays: readonly string[]
  selfId?: string
  course?: { courseName?: string; isActive?: boolean; periodsPerWeek?: number; gradeLevels?: string[] }
  yearStatus?: string
  /** Students already in the classroom (edit). */
  enrolled?: number
  /** Seats in the chosen room, when recorded. */
  roomSeats?: number
  /** Display names by staff id. */
  staffNames?: Readonly<Record<string, string>>
  dayLabels?: Readonly<Record<string, string>>
  periodLabels?: Readonly<Record<string, string>>
}

export function toRuleDraft(draft: ClassroomFormDraft, selfId?: string): ClassroomDraft {
  return {
    sectionId: selfId,
    courseId: draft.courseId,
    academicYearId: draft.academicYearId,
    termId: draft.termId || undefined,
    staffIds: [draft.primaryTeacherId, ...(draft.coTeacherIds ?? [])].filter((id): id is string => !!id),
    locationId: draft.locationId || undefined,
    meetings: draft.meetings,
  }
}

export function evaluateClassroomChecks(input: ClassroomCheckInput): ClassroomCheck[] {
  const { mode, draft, sections, schoolDays, selfId, course, yearStatus, enrolled = 0, roomSeats } = input
  const name = (id: string) => input.staffNames?.[id] ?? id
  const day = (id: string) => input.dayLabels?.[id] ?? id
  const period = (id: string) => input.periodLabels?.[id] ?? id
  const rule = toRuleDraft(draft, selfId)
  const checks: ClassroomCheck[] = []

  if (!draft.courseId || !course) checks.push({ id: 'course', status: 'pending', key: 'coursePending' })
  else if (course.isActive === false)
    checks.push({ id: 'course', status: 'error', key: 'courseInactive', values: { course: course.courseName ?? '' } })
  else checks.push({ id: 'course', status: 'ok', key: 'courseActive', values: { course: course.courseName ?? '' } })

  if (mode === 'create') {
    if (!draft.academicYearId) checks.push({ id: 'year', status: 'pending', key: 'yearPending' })
    else if (!yearTakesClassrooms(yearStatus))
      checks.push({ id: 'year', status: 'error', key: 'yearClosed', values: { status: yearStatus ?? '' } })
    else checks.push({ id: 'year', status: 'ok', key: 'yearOpen' })
  }

  const identifier = draft.sectionNumber?.trim() ?? ''
  const taken = identifier
    ? classroomTakingIdentifier(identifier, sections, draft.courseId, draft.academicYearId, selfId)
    : undefined
  if (!identifier) checks.push({ id: 'identifier', status: 'pending', key: 'identifierPending' })
  else if (taken) {
    const suggestion = suggestIdentifier(
      identifiersInUse(sections, draft.courseId, draft.academicYearId, selfId),
      course?.courseName,
      course?.gradeLevels ?? [],
    )
    checks.push({ id: 'identifier', status: 'error', key: 'identifierTaken', values: { identifier, suggestion } })
  } else checks.push({ id: 'identifier', status: 'ok', key: 'identifierFree', values: { identifier } })

  const dupes = duplicateStaff(draft.primaryTeacherId, draft.coTeacherIds ?? [])
  if (!draft.primaryTeacherId) checks.push({ id: 'staff', status: 'pending', key: 'teacherPending' })
  else if (dupes.length > 0)
    checks.push({ id: 'staff', status: 'error', key: 'staffDuplicate', values: { names: dupes.map(name).join(', ') } })
  else checks.push({ id: 'staff', status: 'ok', key: 'staffOk' })

  const busy = busyCells(rule, sections, schoolDays)
  const clashes = clashesIn(draft.meetings, busy)
  const clashCheck = (reason: BusyCell['reason'], id: string): ClassroomCheck => {
    const found = clashes.filter((c) => c.reason === reason)
    if (found.length === 0) return { id, status: 'ok', key: reason === 'teacher' ? 'teacherFree' : 'roomFree' }
    const first = found[0]
    return {
      id,
      status: 'error',
      key: reason === 'teacher' ? 'teacherClash' : 'roomClash',
      values: {
        teacher: first.staffId ? name(first.staffId) : '',
        classroom: first.label,
        day: day(first.dayId),
        period: period(first.periodId),
        more: String(found.length - 1),
      },
    }
  }
  if (draft.meetings.length === 0 || rule.staffIds.length === 0)
    checks.push({ id: 'teacherClash', status: 'pending', key: 'teacherClashPending' })
  else checks.push(clashCheck('teacher', 'teacherClash'))
  if (draft.meetings.length === 0 || !rule.locationId)
    checks.push({ id: 'roomClash', status: 'pending', key: 'roomClashPending' })
  else checks.push(clashCheck('room', 'roomClash'))

  const capacity = Number(draft.maxEnrollment)
  if (draft.maxEnrollment === undefined || draft.maxEnrollment === '' || !Number.isFinite(capacity))
    checks.push({ id: 'capacity', status: 'pending', key: 'capacityPending' })
  else {
    const issues = capacityIssues(capacity, enrolled, roomSeats)
    checks.push(
      issues.belowEnrollment
        ? { id: 'capacity', status: 'error', key: 'capacityBelowEnrollment', values: { enrolled: String(enrolled) } }
        : issues.overRoomSeats
          ? { id: 'capacity', status: 'warn', key: 'capacityOverSeats', values: { seats: String(roomSeats), capacity: String(capacity) } }
          : { id: 'capacity', status: 'ok', key: 'capacityOk', values: { capacity: String(capacity) } },
    )
  }

  const placed = draft.meetings.length
  const fit = meetingsVsCourse(placed, course?.periodsPerWeek)
  if (placed === 0) checks.push({ id: 'meetings', status: 'pending', key: 'meetingsPending' })
  else if (fit === 'under' || fit === 'over')
    checks.push({
      id: 'meetings',
      status: 'warn',
      key: fit === 'under' ? 'meetingsUnder' : 'meetingsOver',
      values: { placed: String(placed), target: String(course?.periodsPerWeek) },
    })
  else checks.push({ id: 'meetings', status: 'ok', key: 'meetingsPlaced', values: { placed: String(placed) } })

  if (rule.staffIds.length > 0 && placed > 0) {
    const over = rule.staffIds
      .map((id) => ({ id, periods: teacherLoad(id, rule, sections, schoolDays) }))
      .filter((l) => l.periods > TEACHER_LOAD_LIMIT)
    if (over.length === 0)
      checks.push({ id: 'load', status: 'ok', key: 'loadOk', values: { limit: String(TEACHER_LOAD_LIMIT) } })
    for (const l of over)
      checks.push({
        id: `load-${l.id}`,
        status: 'warn',
        key: 'loadOver',
        values: { teacher: name(l.id), periods: String(l.periods), limit: String(TEACHER_LOAD_LIMIT) },
      })
  }

  if (mode === 'edit') checks.push({ id: 'identifierLock', status: 'pending', key: 'identifierLockPending' })
  checks.push({ id: 'server', status: 'pending', key: 'serverPending' })
  return checks
}

/** Everything the classroom pages wait on from the backend, by feature. */
export const CLASSROOM_PENDING = {
  checks: {
    label: 'Classroom checks on the server',
    endpoints: ['POST /academics/sections/check', 'GET /academics/sections/identifier-availability'],
  },
  availability: {
    label: 'Free times across the school',
    endpoints: ['GET /academics/sections/availability'],
  },
  meetings: {
    label: 'More than one period a week',
    endpoints: ['POST|PATCH /academics/sections · meetings[]'],
  },
  staffRoles: {
    label: 'Co-teacher roles',
    endpoints: ['POST|PATCH /academics/sections · staff[] with positions'],
  },
  environment: {
    label: 'Learning environment and teaching language',
    endpoints: ['POST|PATCH /academics/sections · educationalEnvironment, instructionLanguage'],
  },
  effectiveDate: {
    label: 'Changes from a chosen date',
    endpoints: ['PATCH /academics/sections/:id · effectiveDate'],
  },
  impact: {
    label: 'Edit impact and identifier lock',
    endpoints: ['GET /academics/sections/:id/impact'],
  },
  close: {
    label: 'Close classroom',
    endpoints: ['POST /academics/sections/:id/close'],
  },
  roster: {
    label: 'Roster PDF',
    endpoints: ['GET /academics/sections/:id/roster.pdf'],
  },
  move: {
    label: 'Move between classrooms',
    endpoints: ['POST /academics/sections/:id/students/:studentId/move'],
  },
} satisfies Record<string, { label: string; endpoints: PendingEndpoint[] }>

export type ClassroomPendingFeature = keyof typeof CLASSROOM_PENDING

export function classroomBackendPending(feature: ClassroomPendingFeature, opts?: { everyClick?: boolean }): void {
  const { label, endpoints } = CLASSROOM_PENDING[feature]
  if (opts) backendPending(label, endpoints, opts)
  else backendPending(label, endpoints)
}
