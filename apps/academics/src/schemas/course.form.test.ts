import { describe, it, expect } from 'vitest'
import { courseFormSchema, sortGradeCodes } from './course.form'

describe('sortGradeCodes', () => {
  it('sorts into canonical catalog order (PG → … → 10)', () => {
    expect(sortGradeCodes(['1', 'PG', 'LKG', 'NUR'])).toEqual(['PG', 'NUR', 'LKG', '1'])
  })

  it('sorts numeric grades numerically, not lexically', () => {
    expect(sortGradeCodes(['10', '2', '9'])).toEqual(['2', '9', '10'])
  })

  it('dedupes and drops nothing for known codes', () => {
    expect(sortGradeCodes(['7', '6', '7'])).toEqual(['6', '7'])
  })
})

describe('courseFormSchema', () => {
  const valid = {
    courseCode: 'NCF-OCS-G68',
    courseName: 'Computer Science',
    academicSubject: 'optional_computer_science',
    courseType: 'elective',
    credits: 1,
    typicalDuration: 'year',
    gradeLevels: ['6', '7', '8'],
  }

  it('keeps materials, so they reach the save payload', () => {
    const parsed = courseFormSchema.parse({
      ...valid,
      textbooks: [{ type: 'textbook', title: 'Computer Basics', author: '', isbn: '', isRequired: true }],
    })
    expect(parsed.textbooks).toHaveLength(1)
  })

  it('refuses a material without a title', () => {
    expect(() => courseFormSchema.parse({ ...valid, textbooks: [{ type: 'workbook', title: '' }] })).toThrow()
  })

  it('takes a curriculum and a CDC/NEB code', () => {
    const parsed = courseFormSchema.parse({ ...valid, curriculumRef: 'CDC_NCF_2076', stateSubjectCode: '004' })
    expect(parsed.curriculumRef).toBe('CDC_NCF_2076')
    expect(parsed.stateSubjectCode).toBe('004')
  })

  it('no longer carries prerequisites (left off the form)', () => {
    const parsed = courseFormSchema.parse({ ...valid, prerequisites: ['x'] })
    expect('prerequisites' in parsed).toBe(false)
  })

  it('refuses a code with a space and credits above 12', () => {
    expect(() => courseFormSchema.parse({ ...valid, courseCode: 'MATH 08476' })).toThrow()
    expect(() => courseFormSchema.parse({ ...valid, credits: 15 })).toThrow()
  })
})
