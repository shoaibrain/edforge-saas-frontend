import { describe, expect, it } from 'vitest'
import { parseCurriculumSearch } from './curriculum-search'

describe('parseCurriculumSearch', () => {
  it('keeps a numeric grade from a plain link', () => {
    expect(parseCurriculumSearch({ tab: 'grade-levels', grade: 4 }).grade).toBe('4')
    expect(parseCurriculumSearch({ grade: 'UKG' }).grade).toBe('UKG')
  })
  it('drops what does not parse', () => {
    expect(parseCurriculumSearch({ tab: 'nope', band: 'x', check: 'y', view: 'grid' })).toEqual({
      tab: undefined, band: undefined, check: undefined, view: undefined, group: undefined, sel: undefined, gfocus: undefined, who: undefined, grade: undefined,
    })
  })
})
