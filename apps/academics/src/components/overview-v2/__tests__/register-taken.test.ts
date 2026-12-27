/** One class, one answer: the overview, Today's registers and the absent list's "still to mark". */
import { describe, expect, it } from 'vitest'
import { registerTaken } from '@edforge/api-client/register-taken'
import { attendanceTaken } from '../../../lib/school/absent-today'
import { missingClasses } from '../model'

const marked = { sectionId: 'a', courseName: '6 Mathematics', sectionNumber: '', isComplete: false, recordedCount: 14, expected: true }
const unmarked = { ...marked, sectionId: 'b', recordedCount: 0 }

describe('a class the teacher has saved', () => {
  it('counts as taken once anyone is marked, whoever joined or left since', () => {
    expect([marked, unmarked, { ...unmarked, isComplete: true }].map(registerTaken)).toEqual([true, false, true])
  })

  it('is never listed as not taken', () => {
    expect(missingClasses([marked, unmarked]).map((c) => c.key)).toEqual(['b'])
    expect(attendanceTaken([marked, unmarked]).waiting).toEqual(['b'])
  })
})
