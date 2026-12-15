import { describe, expect, it } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import { closesEarly, missingRemarks, overrideReasonProblem, transitionRefusal } from '../transition-guards'

const err = (status: number, data: Record<string, unknown>) => new AxiosError('x', 'ERR', undefined, undefined, { status, data } as AxiosResponse)

describe('exam transition guards (#1608)', () => {
  it('an early close is In progress with the school today before the last day', () => {
    expect(closesEarly({ status: 'in_progress', endDate: '2026-12-08' }, '2026-12-05')).toBe(true)
    expect(closesEarly({ status: 'in_progress', endDate: '2026-12-05' }, '2026-12-05')).toBe(false)
    expect(closesEarly({ status: 'scheduled', endDate: '2026-12-08' }, '2026-12-05')).toBe(false)
  })

  it('measures the reason trimmed, 10 to 500 characters', () => {
    expect(overrideReasonProblem('   short   ')).toBe('short')
    expect(overrideReasonProblem('ten chars!')).toBeNull()
    expect(overrideReasonProblem('x'.repeat(501))).toBe('long')
  })

  it('reads the 409 codes and the missing count wherever the envelope puts it', () => {
    expect(transitionRefusal(err(409, { code: 'EXAM_CLOSE_BEFORE_END_DATE' }))).toEqual({ kind: 'closeEarly' })
    expect(transitionRefusal(err(409, { code: 'EXAM_PUBLISH_INCOMPLETE_REMARKS', missingRemarksCount: 12 }))).toEqual({ kind: 'incompleteRemarks', missing: 12 })
    expect(transitionRefusal(err(409, { code: 'EXAM_PUBLISH_INCOMPLETE_REMARKS', details: { missingRemarksCount: 3 } }))).toEqual({ kind: 'incompleteRemarks', missing: 3 })
    expect(transitionRefusal(err(409, { code: 'EXAM_PUBLISH_INCOMPLETE_REMARKS' }))).toEqual({ kind: 'incompleteRemarks', missing: null })
    expect(transitionRefusal(err(409, { code: 'EXAM_MARKS_MISSING', marksLeft: 14 }))).toEqual({ kind: 'missingMarks', marksLeft: 14 })
    expect(transitionRefusal(err(409, { code: 'EXAM_MARKS_MISSING' }))).toEqual({ kind: 'missingMarks', marksLeft: null })
    expect(transitionRefusal(err(409, { code: 'EXAM_STATE_INVALID_TRANSITION' }))).toBeNull()
    expect(transitionRefusal(err(400, { code: 'EXAM_CLOSE_BEFORE_END_DATE' }))).toBeNull()
  })

  it('counts cards missing a remark or conduct', () => {
    expect(missingRemarks([{ classTeacherRemark: 'ok', conduct: 'A' }, { classTeacherRemark: ' ', conduct: 'A' }, { classTeacherRemark: 'ok', conduct: undefined }])).toBe(2)
  })
})
