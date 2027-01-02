/**
 * The evaluator sends `attendancePct: null` when no day has a mark (and holds
 * the student for review as `attendance_unavailable`). A null reads as no
 * attendance; a 0 is a real 0%, not "nothing recorded".
 */
import { describe, expect, it } from 'vitest'
import { reasonLines, type Translate } from '../year-end'
import type { EvaluationResult } from '../year-end.service'

const t: Translate = (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key)
const result = (attendancePct: number | null, retainedReasons: EvaluationResult['retainedReasons'] = []): EvaluationResult => ({
  enrollmentId: 'e1',
  studentId: 's1',
  eligible: retainedReasons.length === 0,
  suggestedDecision: retainedReasons.length === 0 ? 'promoted' : 'retained',
  retainedReasons,
  details: { overallPassedSubjects: 6, overallFailedSubjects: 0, failedSubjectIds: [], attendancePct, passingThresholdPct: 35, minAttendancePct: 80 },
})

describe('reasonLines, attendance', () => {
  it('reads a null rate as no attendance recorded', () => {
    expect(reasonLines(result(null), t)).toEqual(['yearEnd.promote.reason.passedNoAttendance'])
    expect(reasonLines(result(null, ['attendance_unavailable']), t)).toEqual(['yearEnd.promote.reason.noAttendance'])
    expect(reasonLines(result(null, ['no_terminal_card']), t)).toEqual(['yearEnd.promote.reason.noResult', 'yearEnd.promote.reason.noAttendance'])
  })

  it('reads 0 as a real 0%', () => {
    expect(reasonLines(result(0), t)).toEqual(['yearEnd.promote.reason.passed {"pct":0}'])
    expect(reasonLines(result(0, ['attendance_failure']), t)).toEqual(['yearEnd.promote.reason.attendance {"pct":0,"min":80}'])
    expect(reasonLines(result(0, ['no_terminal_card']), t)).toEqual(['yearEnd.promote.reason.noResult', 'yearEnd.promote.reason.attendanceOnly {"pct":0}'])
  })
})

describe('reasonLines, overall pass mark', () => {
  it('names the pass mark a student held back is under', () => {
    expect(reasonLines(result(90, ['below_pass_mark']), t)).toEqual(['yearEnd.promote.reason.belowPassMark {"pass":35}'])
  })
})
