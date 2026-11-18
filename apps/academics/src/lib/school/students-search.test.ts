import { describe, expect, it } from 'vitest'
import { parseStudentsSearch } from './students-search'

describe('parseStudentsSearch', () => {
  it('keeps a numeric grade from a plain link and known values', () => {
    expect(parseStudentsSearch({ tab: 'families', grade: 4, check: 'no_classroom', group: 'family', status: 'left' })).toMatchObject({ tab: 'families', grade: '4', check: 'no_classroom', group: 'family', status: 'left' })
  })
  it('drops what does not parse', () => {
    expect(parseStudentsSearch({ tab: 'x', check: 'y', status: 'active_pending', sel: 'not-a-uuid', stage: 'z' })).toEqual({
      tab: undefined, grade: undefined, check: undefined, group: undefined, status: undefined, sel: undefined, stage: undefined, year: undefined,
    })
  })
})
