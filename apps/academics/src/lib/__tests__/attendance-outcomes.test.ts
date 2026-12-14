import { describe, expect, it } from 'vitest'
import { hasProblems, outcomeLines, ownedElsewhere, sortOutcomes } from '../attendance-outcomes'

const t = (key: string, o?: Record<string, unknown>) => (o?.names ? `${key}: ${o.names}` : key)
const names: Record<string, string> = { a: 'Asha', b: 'Bikash', c: 'Chetana', d: 'Dipa', e: 'Era', f: 'Fulmaya' }

describe('sortOutcomes (edforge#1659)', () => {
  it('reads every outcome class and lists each student once', () => {
    const s = sortOutcomes(['a', 'b', 'c', 'd', 'e', 'f', 'g'], {
      outcomes: [
        { studentId: 'a', result: 'created' },
        { studentId: 'b', result: 'unchanged', replayed: true },
        { studentId: 'c', result: 'conflict', code: 'ATTENDANCE_VERSION_CONFLICT', currentVersion: 5 },
        { studentId: 'd', result: 'conflict', code: 'ATTENDANCE_DAY_OWNED', ownerSectionId: 'sec-2', ownerStatus: 'present' },
        { studentId: 'e', result: 'refused', code: 'ATTENDANCE_STUDENT_NOT_ON_ROSTER' },
        { studentId: 'f', result: 'failed' },
      ],
    })
    expect(s.saved).toEqual(['a', 'b'])
    expect(s.conflict.map((o) => o.studentId)).toEqual(['c', 'd'])
    expect(s.refused.map((o) => o.studentId)).toEqual(['e'])
    // g has no outcome: not known to be saved, so it is sent again.
    expect(s.retry).toEqual(['f', 'g'])
    expect(ownedElsewhere(s)).toEqual(['d'])
    expect(hasProblems(s)).toBe(true)
  })

  it('without outcomes, the errors are sent again and the rest are saved', () => {
    const s = sortOutcomes(['a', 'b'], { errors: [{ studentId: 'b', error: 'x' }] })
    expect(s).toEqual({ saved: ['a'], conflict: [], refused: [], retry: ['b'] })
    expect(hasProblems(sortOutcomes(['a'], undefined))).toBe(false)
  })

  it('names the students by reason', () => {
    const s = sortOutcomes(['c', 'd', 'e', 'f'], {
      outcomes: [
        { studentId: 'c', result: 'conflict', code: 'ATTENDANCE_VERSION_CONFLICT' },
        { studentId: 'd', result: 'refused', code: 'ATTENDANCE_DAY_OWNED' },
        { studentId: 'e', result: 'refused', code: 'SECTION_CLOSED' },
        { studentId: 'f', result: 'failed' },
      ],
    })
    expect(outcomeLines(s, (id) => names[id], t)).toEqual([
      'classrooms.progress.roll.conflict: Chetana',
      'classrooms.progress.roll.outcome.owned: Dipa',
      'classrooms.progress.refusal.sectionClosed',
      'classrooms.progress.roll.outcome.retrying: Fulmaya',
    ])
  })

  it('names rows refused because the classroom does not meet (edforge#1767)', () => {
    const s = sortOutcomes(['c'], { outcomes: [{ studentId: 'c', result: 'refused', code: 'ATTENDANCE_SECTION_NOT_MEETING' }] })
    expect(outcomeLines(s, (id) => names[id], t)).toEqual(['classrooms.progress.roll.outcome.notMeeting: Chetana'])
  })
})
