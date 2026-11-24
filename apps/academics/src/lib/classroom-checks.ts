/**
 * The summary rail's check list for the classroom pages. The browser answers
 * at once from the draft and the school's loaded classrooms; the server's dry
 * run (POST /sections/check), its identifier check and the classroom's impact
 * then confirm or overrule each row. Rows carry an i18n key under
 * `classrooms.page.checks`, or the server issue to word, so the list can be
 * tested without translations.
 */
import { backendPending, type PendingEndpoint } from './backend-pending'
import type { SectionRuleIssue } from '../types/wave1'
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
  /** A row the server's dry run answered: word it with `sectionIssueText`. */
  issue?: SectionRuleIssue
}

export interface ServerSectionRules {
  /** idle: nothing to check yet; done: the answer is for the draft on screen. */
  status: 'idle' | 'checking' | 'failed' | 'done'
  errors: readonly SectionRuleIssue[]
  warnings: readonly SectionRuleIssue[]
}

/** The server's answer for the identifier in the field. */
export interface IdentifierCheck {
  state: 'checking' | 'free' | 'taken' | 'failed'
  /** The next free identifier, when taken. */
  suggestion?: string
}

/** Edit: whether attendance or marks already use the identifier (from the classroom's impact). */
export type IdentifierLock = 'checking' | 'locked' | 'free' | 'failed'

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
  /** The school's classrooms for the year, as loaded. */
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
  server?: ServerSectionRules
  identifierServer?: IdentifierCheck
  /** Edit, once the identifier differs from the stored one. */
  identifierLock?: IdentifierLock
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
  } else if (input.identifierServer?.state === 'taken')
    // The server counts classrooms the loaded list leaves out.
    checks.push({
      id: 'identifier',
      status: 'error',
      key: 'identifierTaken',
      values: { identifier, suggestion: input.identifierServer.suggestion ?? '' },
    })
  else checks.push({ id: 'identifier', status: 'ok', key: 'identifierFree', values: { identifier } })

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

  if (mode === 'edit' && input.identifierLock) checks.push(lockCheck(input.identifierLock, identifier))
  return withServer(checks, input.server ?? { status: 'idle', errors: [], warnings: [] })
}

function lockCheck(lock: IdentifierLock, identifier: string): ClassroomCheck {
  switch (lock) {
    case 'locked':
      return { id: 'identifierLock', status: 'error', key: 'identifierLocked', values: { identifier } }
    case 'free':
      return { id: 'identifierLock', status: 'ok', key: 'identifierCanChange' }
    case 'failed':
      return { id: 'identifierLock', status: 'warn', key: 'identifierLockFailed' }
    default:
      return { id: 'identifierLock', status: 'pending', key: 'identifierLockChecking' }
  }
}

/** The browser row a server issue answers. */
function rowOf(issue: SectionRuleIssue): string {
  switch (issue.code) {
    case 'SECTION_YEAR_CLOSED':
      return 'year'
    case 'SECTION_COURSE_INACTIVE':
    case 'COURSE_ARCHIVED':
      return 'course'
    case 'SECTION_IDENTIFIER_TAKEN':
      return 'identifier'
    case 'SECTION_STAFF_DUPLICATE':
    case 'SECTION_TEACHER_OF_RECORD_REQUIRED':
    case 'SECTION_STAFF_CONFLICT':
      return 'staff'
    case 'SECTION_MEETING_DUPLICATE':
    case 'SECTION_MEETING_NOT_SCHOOL_DAY':
    case 'SECTION_MEETINGS_DIFFER_FROM_COURSE':
      return 'meetings'
    case 'SECTION_TEACHER_CLASH':
      return 'teacherClash'
    case 'SECTION_ROOM_CLASH':
      return 'roomClash'
    case 'SECTION_CAPACITY_BELOW_ENROLLMENT':
      return 'capacity'
    case 'SECTION_EFFECTIVE_DATE_IN_FUTURE':
      return 'effectiveDate'
    case 'SECTION_TEACHER_OVERLOADED':
      return `load-${issue.meta.staffId}`
  }
}

const RANK: Record<CheckStatus, number> = { pending: 0, ok: 0, warn: 1, error: 2 }

/**
 * The server's answer on top of the browser's rows: an issue the browser
 * missed takes over its row (or adds one); a row the browser already flags
 * keeps its own wording. Applied only once the answer is for the draft on
 * screen, so a stale answer never blocks a save.
 */
function withServer(checks: ClassroomCheck[], server: ServerSectionRules): ClassroomCheck[] {
  if (server.status === 'idle') return [...checks, { id: 'server', status: 'pending', key: 'serverIdle' }]
  if (server.status === 'failed') return [...checks, { id: 'server', status: 'warn', key: 'serverFailed' }]
  if (server.status === 'checking') return [...checks, { id: 'server', status: 'pending', key: 'serverChecking' }]
  const out = [...checks]
  const answered = new Set<string>()
  const issues = [...server.errors, ...server.warnings]
  for (const issue of issues) {
    const id = rowOf(issue)
    if (answered.has(id)) continue
    answered.add(id)
    const status: CheckStatus = issue.severity === 'error' ? 'error' : 'warn'
    const at = out.findIndex((c) => c.id === id || (id.startsWith('load-') && c.id === 'load'))
    const row: ClassroomCheck = { id, status, key: 'server', issue }
    if (at === -1) out.push(row)
    else if (RANK[out[at].status] < RANK[status]) out[at] = row
  }
  if (issues.length === 0) out.push({ id: 'server', status: 'ok', key: 'serverOk' })
  return out
}

/** What the classroom pages still wait on from the backend, by feature. */
export const CLASSROOM_PENDING = {
  close: {
    label: 'Close classroom',
    endpoints: ['POST /academics/sections/:id/close'],
  },
} satisfies Record<string, { label: string; endpoints: PendingEndpoint[] }>

export type ClassroomPendingFeature = keyof typeof CLASSROOM_PENDING

export function classroomBackendPending(feature: ClassroomPendingFeature, opts?: { everyClick?: boolean }): void {
  const { label, endpoints } = CLASSROOM_PENDING[feature]
  if (opts) backendPending(label, endpoints, opts)
  else backendPending(label, endpoints)
}
