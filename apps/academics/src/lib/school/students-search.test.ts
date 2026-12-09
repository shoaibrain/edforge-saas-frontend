import { describe, expect, it } from 'vitest'
import { parseStudentsSearch } from './students-search'

describe('parseStudentsSearch', () => {
  it('keeps a numeric grade from a plain link and known values', () => {
    expect(parseStudentsSearch({ tab: 'families', grade: 4, check: 'no_classroom', group: 'family', status: 'left' })).toMatchObject({ tab: 'families', grade: '4', check: 'no_classroom', group: 'family', status: 'left' })
  })
  it('drops what does not parse', () => {
    expect(parseStudentsSearch({ tab: 'x', q: '   ', check: 'y', status: 'active', sel: 'not-a-uuid', stage: 'z' })).toEqual({
      tab: undefined, q: undefined, grade: undefined, check: undefined, group: undefined, status: undefined, sel: undefined, stage: undefined, year: undefined,
    })
  })
  it('keeps a non-default scope; active is the default and needs no ?status= (S3-04)', () => {
    expect(parseStudentsSearch({ status: 'active_pending' }).status).toBe('active_pending')
    expect(parseStudentsSearch({ status: 'all' }).status).toBe('all')
    expect(parseStudentsSearch({ status: 'active' }).status).toBeUndefined()
  })
  it('opens the old guardians tab as the people view of families, and keeps a view only on families', () => {
    expect(parseStudentsSearch({ tab: 'guardians' })).toMatchObject({ tab: 'families', view: 'people' })
    expect(parseStudentsSearch({ tab: 'families', view: 'people' }).view).toBe('people')
    expect(parseStudentsSearch({ tab: 'enrollments', view: 'people' }).view).toBeUndefined()
    expect(parseStudentsSearch({ tab: 'families', view: 'x' }).view).toBeUndefined()
  })
  it('keeps the family a phone opens', () => {
    expect(parseStudentsSearch({ tab: 'families', family: 'fam-1' })).toMatchObject({ tab: 'families', family: 'fam-1' })
    expect(parseStudentsSearch({ family: '' }).family).toBeUndefined()
  })
  it('keeps the search trimmed, a numeric one as text, and drops one past 100 characters', () => {
    expect(parseStudentsSearch({ q: '  Costredesign ' }).q).toBe('Costredesign')
    expect(parseStudentsSearch({ q: 9841 }).q).toBe('9841')
    expect(parseStudentsSearch({ q: 'a'.repeat(101) }).q).toBeUndefined()
  })
  it('keeps the page from 2 and a 50 or 100 page size; the defaults stay out of the URL (S8-02)', () => {
    expect(parseStudentsSearch({ page: '3', size: '50' })).toMatchObject({ page: 3, size: 50 })
    expect(parseStudentsSearch({ page: 1, size: 25 })).toMatchObject({ page: undefined, size: undefined })
    expect(parseStudentsSearch({ page: 'x', size: 30 })).toMatchObject({ page: undefined, size: undefined })
  })
})
