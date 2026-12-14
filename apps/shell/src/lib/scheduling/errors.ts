import { readApiError, readDomainCode } from '@edforge/api-client/errors'

export interface SchedulingError {
  /** i18n key, with its namespace. */
  key: string
  values?: Record<string, string | number>
  /** The bell schedule that already covers the grades (BELL_GRADE_CONFLICT). */
  link?: { bellScheduleId: string }
  /** The server's own words, shown as is instead of `key` (uncoded 400 and 409). */
  message?: string
}

const NS = 'scheduling:errors.'
const MAX_DATES = 5

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : [])

/** The first line of a message, or undefined when it is empty or looks like a stack trace. */
function safeMessage(message: string): string | undefined {
  const line = message.split('\n')[0]?.trim() ?? ''
  if (line === '' || /^Request failed with status code/.test(line) || /^\w*(Error|Exception)\b/.test(line) || /\bat\s+\S+\s+\(?[^\s()]+:\d+:\d+\)?/.test(line)) return undefined
  return line
}

function fromCode(code: string, payload: Record<string, unknown>): SchedulingError | undefined {
  const meta = record(payload.meta)
  switch (code) {
    case 'BELL_DEFAULT_HAS_GRADES':
      return { key: `${NS}defaultHasGrades` }
    case 'BELL_SCHEDULE_IN_USE':
      return { key: payload.reason === 'calendar_dates' ? `${NS}bellInUse.calendarDates` : `${NS}bellInUse.default` }
    case 'BELL_UNKNOWN_GRADE':
      return { key: `${NS}unknownGrade`, values: { grades: strings(meta.gradeLevels).join(', ') } }
    case 'BELL_GRADE_CONFLICT': {
      const id = typeof meta.bellScheduleId === 'string' ? meta.bellScheduleId : undefined
      return {
        key: `${NS}gradeConflict`,
        values: { grades: strings(meta.gradeLevels).join(', ') },
        ...(id ? { link: { bellScheduleId: id } } : {}),
      }
    }
    case 'BELL_LEAVES_GRADES_UNCOVERED': {
      const grades = strings(meta.gradeLevels)
      const date = typeof meta.date === 'string' ? meta.date.slice(0, 10) : ''
      return grades.length ? { key: `${NS}leavesGradesUncovered`, values: { grades: grades.join(', '), date } } : { key: `${NS}leavesSchoolUncovered`, values: { date } }
    }
    case 'BELL_PERIOD_OUTSIDE_HOURS': {
      const periods = (Array.isArray(meta.periods) ? meta.periods : [])
        .map((p) => record(p))
        .map((p) => (typeof p.classPeriodName === 'string' && typeof p.startTime === 'string' && typeof p.endTime === 'string' ? `${p.classPeriodName} (${p.startTime}–${p.endTime})` : ''))
        .filter((p) => p !== '')
      const start = typeof meta.startTime === 'string' ? meta.startTime : ''
      const end = typeof meta.endTime === 'string' ? meta.endTime : ''
      if (periods.length === 0 || !start || !end) return { key: `${NS}periodOutsideHours.unnamed` }
      return { key: `${NS}periodOutsideHours.${meta.hoursOf === 'bell' ? 'bell' : 'school'}`, values: { periods: periods.join(', '), start, end, count: periods.length } }
    }
    case 'BELL_NO_CLASS_PERIOD':
      return { key: `${NS}noClassPeriod` }
    case 'BELL_PERIODS_OVERLAP': {
      const [a, b] = (Array.isArray(meta.periods) ? meta.periods : []).map((p) => record(p))
      const named = (p: Record<string, unknown> | undefined) => (p && typeof p.classPeriodName === 'string' ? p.classPeriodName : '')
      const timed = (p: Record<string, unknown> | undefined) => (p && typeof p.startTime === 'string' && typeof p.endTime === 'string' ? `${p.startTime}–${p.endTime}` : '')
      if (!named(a) || !named(b)) return { key: `${NS}periodsOverlapUnnamed` }
      return { key: `${NS}periodsOverlap`, values: { first: named(a), firstTime: timed(a), second: named(b), secondTime: timed(b) } }
    }
    case 'BELL_NAME_TAKEN':
      return { key: `${NS}nameTaken` }
    case 'BELL_WRITE_CONTENDED':
      return { key: `${NS}writeContended` }
    case 'BELL_BACKDATED_SWAP': {
      const date = typeof meta.effectiveDate === 'string' ? meta.effectiveDate.slice(0, 10) : ''
      return { key: `${NS}backdatedSwap`, values: { date } }
    }
    case 'BELL_SUPERSEDES':
      return { key: `${NS}supersedes`, values: { date: typeof meta.endDate === 'string' ? meta.endDate.slice(0, 10) : '' } }
    case 'BELL_HOURS_INVALID':
      return { key: `${NS}hoursInvalid` }
    case 'BELL_PERIOD_DUPLICATE_CLASS_PERIOD':
      return { key: `${NS}periodDuplicate` }
    case 'BELL_PERIOD_UNKNOWN_CLASS_PERIOD':
      return { key: `${NS}periodUnknown` }
    case 'CLASS_PERIOD_IN_USE': {
      const count = typeof payload.sectionCount === 'number' ? payload.sectionCount : null
      return count === null ? { key: `${NS}periodInUseUnchecked` } : { key: `${NS}periodInUse`, values: { count } }
    }
    case 'SINGLE_HOLDER_CONTENDED':
      return { key: 'common:holder.contended' }
    case 'BELL_SCHEDULE_NOT_FOUND':
      return { key: `${NS}bellNotFound` }
    case 'BLOCK_CONFLICTS_OPERATOR_DATES': {
      const dates = strings(record(payload.details).conflictingDates)
      if (dates.length === 0) return { key: `${NS}operatorDatesRaced` }
      const shown = dates.slice(0, MAX_DATES).join(', ')
      return dates.length > MAX_DATES
        ? { key: `${NS}operatorDatesMore`, values: { dates: shown, count: dates.length - MAX_DATES } }
        : { key: `${NS}operatorDates`, values: { dates: shown } }
    }
    case 'ROUTINE_BLOCKS_OVERLAP':
      return { key: `${NS}routineBlocksOverlap` }
    case 'ROUTINE_NOT_FOUND':
      return { key: `${NS}routineNotFound` }
    case 'TIMETABLE_SCOPE':
      return { key: `${NS}timetableScope` }
    case 'TIMETABLE_STAFF_ONLY':
      return { key: `${NS}timetableStaffOnly` }
    case 'INVALID_TIMETABLE_QUERY':
      return { key: `${NS}timetableQuery`, values: { fields: strings(meta.fields).join(', ') } }
    case 'SCHOOL_ID_MISMATCH':
      return { key: `${NS}schoolMismatch` }
    case 'NO_CURRENT_AY':
      return { key: `${NS}noCurrentYear` }
    default:
      return undefined
  }
}

const isBellRoute = (err: unknown, payload: Record<string, unknown>): boolean => {
  const url = record(record(err).config).url
  const path = typeof url === 'string' ? url : typeof payload.path === 'string' ? payload.path : ''
  return path.includes('bell-schedules')
}

/** What to tell the operator about a failed scheduling request. */
export function schedulingErrorKey(err: unknown): SchedulingError {
  const { status, message } = readApiError(err)
  const data = record(record(record(err).response).data)
  const code = readDomainCode(err)
  if (code) {
    const mapped = fromCode(code, data)
    if (mapped) return mapped
  }
  if (status === undefined) return { key: `${NS}network` }
  if (status >= 500) return { key: `${NS}generic` }
  if (status === 403) return { key: `${NS}forbidden` }
  if (status === 404) return { key: isBellRoute(err, data) ? `${NS}bellNotFound` : `${NS}notFound` }
  const safe = safeMessage(message)
  return safe ? { key: `${NS}generic`, message: safe } : { key: `${NS}generic` }
}

export function schedulingErrorMessage(err: unknown, t: (key: string, values?: Record<string, unknown>) => string): string {
  const e = schedulingErrorKey(err)
  return e.message ?? t(e.key, e.values)
}
