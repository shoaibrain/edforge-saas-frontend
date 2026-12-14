import { describe, expect, it } from 'vitest'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { schedulingErrorKey, schedulingErrorMessage } from '../errors'

const wire = (status: number, data: Record<string, unknown>, url = '/schools/s1/x') => ({
  message: `Request failed with status code ${status}`,
  config: { url },
  response: { status, data: { statusCode: status, message: 'server words', ...data } },
})

const cases: Array<[string, number, Record<string, unknown>, ReturnType<typeof schedulingErrorKey>]> = [
  ['BELL_DEFAULT_HAS_GRADES', 400, { code: 'BELL_DEFAULT_HAS_GRADES' }, { key: 'scheduling:errors.defaultHasGrades' }],
  ['BELL_SCHEDULE_IN_USE default', 409, { code: 'BELL_SCHEDULE_IN_USE', reason: 'default' }, { key: 'scheduling:errors.bellInUse.default' }],
  ['BELL_SCHEDULE_IN_USE calendar_dates', 409, { code: 'BELL_SCHEDULE_IN_USE', reason: 'calendar_dates' }, { key: 'scheduling:errors.bellInUse.calendarDates' }],
  ['BELL_UNKNOWN_GRADE', 400, { code: 'BELL_UNKNOWN_GRADE', meta: { gradeLevels: ['11', '12'] } }, { key: 'scheduling:errors.unknownGrade', values: { grades: '11, 12' } }],
  ['BELL_GRADE_CONFLICT', 409, { code: 'BELL_GRADE_CONFLICT', meta: { bellScheduleId: 'b2', gradeLevels: ['1', '2'] } }, { key: 'scheduling:errors.gradeConflict', values: { grades: '1, 2' }, link: { bellScheduleId: 'b2' } }],
  ['BELL_LEAVES_GRADES_UNCOVERED', 409, { code: 'BELL_LEAVES_GRADES_UNCOVERED', meta: { date: '2026-12-15', gradeLevels: ['NUR', '1'] } }, { key: 'scheduling:errors.leavesGradesUncovered', values: { grades: 'NUR, 1', date: '2026-12-15' } }],
  ['BELL_LEAVES_GRADES_UNCOVERED no grades', 409, { code: 'BELL_LEAVES_GRADES_UNCOVERED', meta: { date: '2026-12-15', gradeLevels: [] } }, { key: 'scheduling:errors.leavesSchoolUncovered', values: { date: '2026-12-15' } }],
  ['BELL_HOURS_INVALID', 400, { code: 'BELL_HOURS_INVALID' }, { key: 'scheduling:errors.hoursInvalid' }],
  ['BELL_PERIOD_DUPLICATE_CLASS_PERIOD', 400, { code: 'BELL_PERIOD_DUPLICATE_CLASS_PERIOD' }, { key: 'scheduling:errors.periodDuplicate' }],
  ['BELL_PERIOD_UNKNOWN_CLASS_PERIOD', 400, { code: 'BELL_PERIOD_UNKNOWN_CLASS_PERIOD' }, { key: 'scheduling:errors.periodUnknown' }],
  ['CLASS_PERIOD_IN_USE', 409, { code: 'CLASS_PERIOD_IN_USE', sectionCount: 3 }, { key: 'scheduling:errors.periodInUse', values: { count: 3 } }],
  ['CLASS_PERIOD_IN_USE null count', 409, { code: 'CLASS_PERIOD_IN_USE', sectionCount: null }, { key: 'scheduling:errors.periodInUseUnchecked' }],
  ['SINGLE_HOLDER_CONTENDED', 409, { code: 'SINGLE_HOLDER_CONTENDED' }, { key: 'common:holder.contended' }],
  ['BELL_SCHEDULE_NOT_FOUND', 404, { code: 'BELL_SCHEDULE_NOT_FOUND' }, { key: 'scheduling:errors.bellNotFound' }],
  ['BLOCK_CONFLICTS_OPERATOR_DATES', 409, { errorCode: 'BLOCK_CONFLICTS_OPERATOR_DATES', details: { conflictingDates: ['2026-04-14', '2026-04-15'] } }, { key: 'scheduling:errors.operatorDates', values: { dates: '2026-04-14, 2026-04-15' } }],
  ['BLOCK_CONFLICTS_OPERATOR_DATES many', 409, { errorCode: 'BLOCK_CONFLICTS_OPERATOR_DATES', details: { conflictingDates: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'] } }, { key: 'scheduling:errors.operatorDatesMore', values: { dates: 'd1, d2, d3, d4, d5', count: 2 } }],
  ['BLOCK_CONFLICTS_OPERATOR_DATES raced', 409, { errorCode: 'BLOCK_CONFLICTS_OPERATOR_DATES' }, { key: 'scheduling:errors.operatorDatesRaced' }],
  ['BELL_PERIOD_OUTSIDE_HOURS shift', 400, { code: 'BELL_PERIOD_OUTSIDE_HOURS', meta: { hoursOf: 'bell', startTime: '05:45', endTime: '10:30', periods: [{ classPeriodName: 'Morning 8', startTime: '10:15', endTime: '10:50' }] } }, { key: 'scheduling:errors.periodOutsideHours.bell', values: { periods: 'Morning 8 (10:15–10:50)', start: '05:45', end: '10:30', count: 1 } }],
  ['BELL_PERIOD_OUTSIDE_HOURS school', 400, { code: 'BELL_PERIOD_OUTSIDE_HOURS', meta: { hoursOf: 'school', startTime: '10:00', endTime: '16:00', periods: [{ classPeriodName: 'P1', startTime: '09:00', endTime: '09:40' }, { classPeriodName: 'P8', startTime: '16:00', endTime: '16:40' }] } }, { key: 'scheduling:errors.periodOutsideHours.school', values: { periods: 'P1 (09:00–09:40), P8 (16:00–16:40)', start: '10:00', end: '16:00', count: 2 } }],
  ['BELL_PERIOD_OUTSIDE_HOURS without meta', 400, { code: 'BELL_PERIOD_OUTSIDE_HOURS' }, { key: 'scheduling:errors.periodOutsideHours.unnamed' }],
  ['BELL_NO_CLASS_PERIOD', 400, { code: 'BELL_NO_CLASS_PERIOD', meta: { hoursOf: 'school', periods: [] } }, { key: 'scheduling:errors.noClassPeriod' }],
  ['BELL_PERIODS_OVERLAP', 409, { code: 'BELL_PERIODS_OVERLAP', meta: { periods: [{ classPeriodName: 'P1', startTime: '09:00', endTime: '09:40' }, { classPeriodName: 'P2', startTime: '09:30', endTime: '10:10' }] } }, { key: 'scheduling:errors.periodsOverlap', values: { first: 'P1', firstTime: '09:00–09:40', second: 'P2', secondTime: '09:30–10:10' } }],
  ['BELL_PERIODS_OVERLAP without meta', 409, { code: 'BELL_PERIODS_OVERLAP' }, { key: 'scheduling:errors.periodsOverlapUnnamed' }],
  ['BELL_NAME_TAKEN', 409, { code: 'BELL_NAME_TAKEN', meta: { bellScheduleId: 'b2' } }, { key: 'scheduling:errors.nameTaken' }],
  ['BELL_WRITE_CONTENDED', 409, { code: 'BELL_WRITE_CONTENDED' }, { key: 'scheduling:errors.writeContended' }],
  ['BELL_BACKDATED_SWAP', 409, { code: 'BELL_BACKDATED_SWAP', meta: { effectiveDate: '2026-12-10', bellScheduleIds: ['b1'] } }, { key: 'scheduling:errors.backdatedSwap', values: { date: '2026-12-10' } }],
  ['BELL_SUPERSEDES', 409, { code: 'BELL_SUPERSEDES', meta: { effectiveDate: '2027-04-14', endDate: '2027-04-13', bellScheduleIds: ['b1', 'b2'] } }, { key: 'scheduling:errors.supersedes', values: { date: '2027-04-13' } }],
  ['TIMETABLE_SCOPE', 403, { code: 'TIMETABLE_SCOPE' }, { key: 'scheduling:errors.timetableScope' }],
  ['TIMETABLE_STAFF_ONLY', 403, { code: 'TIMETABLE_STAFF_ONLY' }, { key: 'scheduling:errors.timetableStaffOnly' }],
  ['INVALID_TIMETABLE_QUERY', 400, { code: 'INVALID_TIMETABLE_QUERY', meta: { fields: ['view', 'cursor'] } }, { key: 'scheduling:errors.timetableQuery', values: { fields: 'view, cursor' } }],
  ['SCHOOL_ID_MISMATCH as code', 400, { code: 'SCHOOL_ID_MISMATCH', errorCode: 'SCHOOL_ID_MISMATCH' }, { key: 'scheduling:errors.schoolMismatch' }],
  ['SCHOOL_ID_MISMATCH as errorCode', 400, { errorCode: 'SCHOOL_ID_MISMATCH' }, { key: 'scheduling:errors.schoolMismatch' }],
  ['NO_CURRENT_AY as code', 404, { code: 'NO_CURRENT_AY' }, { key: 'scheduling:errors.noCurrentYear' }],
  ['NO_CURRENT_AY as errorCode', 404, { errorCode: 'NO_CURRENT_AY' }, { key: 'scheduling:errors.noCurrentYear' }],
]

describe('schedulingErrorKey', () => {
  it.each(cases)('%s', (_name, status, data, expected) => {
    expect(schedulingErrorKey(wire(status, data))).toEqual(expected)
  })

  it('every key it returns exists in en and ne', () => {
    const has = (lng: 'en' | 'ne', full: string) => {
      const [ns, path] = full.split(':')
      const plural = /periodInUse$|periodOutsideHours\.(bell|school)$/.test(path) ? `${path}_other` : path
      return plural.split('.').reduce<unknown>((node, k) => (node as Record<string, unknown> | undefined)?.[k], (I18N_RESOURCES[lng] as Record<string, unknown>)[ns])
    }
    for (const [, status, data] of cases) {
      const { key } = schedulingErrorKey(wire(status, data))
      expect(typeof has('en', key), key).toBe('string')
      expect(typeof has('ne', key), key).toBe('string')
    }
  })

  it.each(['Conflict', 'BAD_REQUEST', 'CONFLICT'])('ignores the HTTP status name %s in errorCode and keeps the message', (errorCode) => {
    expect(schedulingErrorKey(wire(409, { errorCode, message: 'Periods overlap' }))).toEqual({ key: 'scheduling:errors.generic', message: 'Periods overlap' })
  })

  it('code wins over errorCode', () => {
    expect(schedulingErrorKey(wire(409, { code: 'BELL_HOURS_INVALID', errorCode: 'NO_CURRENT_AY' })).key).toBe('scheduling:errors.hoursInvalid')
  })

  it('an uncoded 400 shows the server message as is', () => {
    expect(schedulingErrorKey(wire(400, { message: 'School hours end before the last period' })).message).toBe('School hours end before the last period')
  })

  it('an uncoded 404 on a bell route is a bell not found', () => {
    expect(schedulingErrorKey(wire(404, { message: 'Bell schedule not found' }, '/schools/s1/bell-schedules/b1'))).toEqual({ key: 'scheduling:errors.bellNotFound' })
    expect(schedulingErrorKey(wire(404, { message: 'nope' }))).toEqual({ key: 'scheduling:errors.notFound' })
  })

  it('never shows a stack trace', () => {
    expect(schedulingErrorKey(wire(400, { message: 'TypeError: x is undefined\n    at foo (/app/main.js:1:2)' }))).toEqual({ key: 'scheduling:errors.generic' })
    expect(schedulingErrorKey(wire(409, { message: 'Overlap\n    at foo (/app/main.js:1:2)' })).message).toBe('Overlap')
    expect(schedulingErrorKey(wire(500, { message: 'Error: boom\n    at x (/a.js:1:1)' }))).toEqual({ key: 'scheduling:errors.generic' })
  })

  it('a 5xx, a network error and a 403 without a code get their own keys', () => {
    expect(schedulingErrorKey(wire(503, { message: 'upstream' })).key).toBe('scheduling:errors.generic')
    expect(schedulingErrorKey(new Error('Network Error'))).toEqual({ key: 'scheduling:errors.network' })
    expect(schedulingErrorKey(wire(403, { message: 'Forbidden resource' }))).toEqual({ key: 'scheduling:errors.forbidden' })
  })

  it('schedulingErrorMessage translates keys and passes server words through', () => {
    const t = (key: string, values?: Record<string, unknown>) => `${key}|${JSON.stringify(values ?? {})}`
    expect(schedulingErrorMessage(wire(409, { code: 'CLASS_PERIOD_IN_USE', sectionCount: 2 }), t)).toBe('scheduling:errors.periodInUse|{"count":2}')
    expect(schedulingErrorMessage(wire(409, { message: 'Overlaps Period 2' }), t)).toBe('Overlaps Period 2')
  })
})
