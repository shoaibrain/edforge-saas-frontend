import { describe, expect, it } from 'vitest'
import { dayOfYear, exitReason, joinedAs, sortForStage, stageCounts, stageDate, stageOf, type EnrollmentLike } from './enrollments'

function e(id: string, grade: string, extra: Partial<EnrollmentLike> = {}): EnrollmentLike {
  return { enrollmentId: id, studentId: `s${id}`, studentName: `Student ${id}`, gradeLevel: grade, status: 'enrolled', enrollmentType: 'new', entryDate: '2026-05-07', ...extra }
}

describe('stages', () => {
  it('puts each enrollment in its stage, no-show before left', () => {
    expect(stageOf(e('1', '6'))).toBe('enrolled')
    expect(stageOf(e('2', '6', { status: 'active' }))).toBe('enrolled')
    expect(stageOf(e('3', '6', { status: 'withdrawn' }))).toBe('left')
    expect(stageOf(e('4', '6', { status: 'transferred' }))).toBe('left')
    expect(stageOf(e('5', '12', { status: 'graduated' }))).toBe('finished')
    expect(stageOf(e('6', '6', { status: 'withdrawn', exitWithdrawTypeDescriptor: 'No show' }))).toBe('noshow')
  })
  it('counts stages, pending from students', () => {
    expect(stageCounts([e('1', '6'), e('3', '6', { status: 'withdrawn' }), e('5', '12', { status: 'completed' })], 6)).toEqual({ pending: 6, enrolled: 1, left: 1, finished: 1, noshow: 0, joined: 1 })
  })
})

describe('reasons and how they joined', () => {
  it('reads Ed-Fi exit types by URI or code', () => {
    expect(exitReason(e('1', '6', { status: 'withdrawn', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Migrated' }))).toBe('moved')
    expect(exitReason(e('2', '6', { status: 'withdrawn', exitWithdrawTypeDescriptor: 'TransferredToOtherSchool' }))).toBe('transferred')
    expect(exitReason(e('3', '6', { status: 'transferred' }))).toBe('transferred')
    expect(exitReason(e('4', '6', { status: 'withdrawn', exitWithdrawTypeDescriptor: 'Something odd' }))).toBeNull()
    expect(exitReason(e('5', '6'))).toBeNull()
  })
  it('maps enrollment types to how the student joined', () => {
    expect(joinedAs(e('1', '6'))).toBe('new')
    expect(joinedAs(e('2', '6', { enrollmentType: 're_enrollment' }))).toBe('returning')
    expect(joinedAs(e('3', '6', { enrollmentType: 'transfer' }))).toBe('transfer_in')
  })
})

describe('dates and order', () => {
  it('uses the date that matters for the stage', () => {
    expect(stageDate(e('1', '6', { entryDate: undefined, enrollmentDate: '2026-06-05' }))).toBe('2026-06-05')
    expect(stageDate(e('2', '6', { status: 'withdrawn', exitWithdrawDate: '2026-09-01' }))).toBe('2026-09-01')
  })
  it('sorts newest first, then grade in school order, then name', () => {
    const rows = [e('a', '10'), e('b', '2'), e('c', 'ECD'), e('d', '6', { entryDate: '2026-09-22' })]
    expect(sortForStage(rows).map((r) => r.enrollmentId)).toEqual(['d', 'c', 'b', 'a'])
  })
  it('works out the day of the year span', () => {
    expect(dayOfYear('2026-04-14', '2027-04-13', '2026-11-18')).toEqual({ day: 219, total: 365 })
    expect(dayOfYear('2026-04-14', '2027-04-13', '2027-05-01')).toBeNull()
    expect(dayOfYear(undefined, '2027-04-13', '2026-11-18')).toBeNull()
  })
})

describe('stageCounts joined (S3-04)', () => {
  it('counts new and transferred-in enrolments as joined, not returning ones', () => {
    const rows = [e('1', '6'), e('2', '6', { enrollmentType: 'returning' }), e('3', '6', { enrollmentType: 'transfer' })]
    expect(stageCounts(rows, 0)).toMatchObject({ enrolled: 3, joined: 2 })
  })
})
