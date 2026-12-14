import { describe, expect, it } from 'vitest'
import { emptyRoutine, routineInput, routineProblems } from '../routines'
import { schedulingErrorKey } from '@/lib/scheduling/errors'

describe('routine draft', () => {
  it('flags an unnamed routine, an unfinished block and a zero-length block', () => {
    const d = emptyRoutine('2026-12-14')
    expect(routineProblems(d)).toEqual(['name', 'blockIncomplete'])
    d.name = 'Hostel'
    d.blocks = [{ name: 'Study', startTime: '19:00', endTime: '19:00', kind: 'study' }]
    expect(routineProblems(d)).toEqual(['blockZero'])
    d.blocks[0]!.endTime = '05:00'
    expect(routineProblems(d)).toEqual([])
  })

  it('sends only what was chosen, and clears the end date when editing', () => {
    const d = { ...emptyRoutine('2026-12-14'), name: ' Hostel ', grades: '1, 2,', weekdays: [5, 0], blocks: [{ name: 'Wake', startTime: '05:00', endTime: '05:30', kind: 'wake' as const }] }
    expect(routineInput(d, false)).toEqual({ name: 'Hostel', scope: 'hostel', gradeLevels: ['1', '2'], weekdays: [0, 5], effectiveDate: '2026-12-14', blocks: d.blocks })
    expect(routineInput(d, true).endDate).toBeNull()
  })

  it('maps the overlap refusal to its message', () => {
    const err = { response: { status: 409, data: { code: 'ROUTINE_BLOCKS_OVERLAP' } }, isAxiosError: true }
    expect(schedulingErrorKey(err).key).toBe('scheduling:errors.routineBlocksOverlap')
  })
})
