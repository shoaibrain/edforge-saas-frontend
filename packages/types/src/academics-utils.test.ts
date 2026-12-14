import { describe, expect, it } from 'vitest'
import { isOpenClassroom, sectionGrade } from './academics-utils'

describe('sectionGrade', () => {
  it('uses the only grade of a course', () => {
    expect(sectionGrade('Anything', ['4'])).toBe('4')
    expect(sectionGrade('Anything', [])).toBeUndefined()
  })

  it('reads a grade code on a word or number boundary', () => {
    expect(sectionGrade('10A', ['9', '10'])).toBe('10')
    expect(sectionGrade('Grade 10 A', ['9', '10'])).toBe('10')
    expect(sectionGrade('1A', ['1', '10'])).toBe('1')
    expect(sectionGrade('LKG B', ['PG', 'NUR', 'LKG', 'UKG'])).toBe('LKG')
  })

  it('reads a grade label, preferring the longest match', () => {
    const labelOf = (c: string) => ({ NUR: 'Nursery', PG: 'Play Group' })[c]
    expect(sectionGrade('Nursery A', ['PG', 'NUR', 'LKG'], labelOf)).toBe('NUR')
    expect(sectionGrade('nursery', ['PG', 'NUR'], labelOf)).toBe('NUR')
    expect(sectionGrade('Grade 10 A', ['1', '10'], (c) => `Grade ${c}`)).toBe('10')
  })

  it('falls back to the lowest grade in catalog order', () => {
    expect(sectionGrade('Section C', ['10', '9'])).toBe('9')
    expect(sectionGrade(undefined, ['UKG', 'NUR'])).toBe('NUR')
  })
})

describe('isOpenClassroom (#1100)', () => {
  it('counts an active classroom with a course that is not closed', () => {
    expect(isOpenClassroom({ courseId: 'c1', isActive: true })).toBe(true)
    expect(isOpenClassroom({ courseId: 'c1', isActive: 'true', status: 'open' })).toBe(true)
  })
  it('leaves out closed, inactive and course-less classrooms', () => {
    expect(isOpenClassroom({ courseId: 'c1', isActive: true, status: 'closed' })).toBe(false)
    expect(isOpenClassroom({ courseId: 'c1', isActive: false })).toBe(false)
    expect(isOpenClassroom({ isActive: true })).toBe(false)
  })
})
