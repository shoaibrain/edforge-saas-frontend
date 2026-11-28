import { describe, expect, it } from 'vitest'
import { PABSON_COURSE_CATALOG } from '@aibrains/shared-types'
import {
  allowedCreditTypes,
  defaultCreditType,
  freeCourseCode,
  isSameGrade,
  suggestCourseCode,
} from './course-rules'

describe('course rules mirror', () => {
  it('suggests the catalog code for every catalog template', () => {
    for (const template of PABSON_COURSE_CATALOG) {
      expect(
        suggestCourseCode({
          academicSubject: template.academicSubject,
          gradeLevels: [...template.gradeLevels],
          curriculumRef: template.curriculumRef as 'CDC_NCF_2076',
        }),
      ).toBe(template.code)
    }
  })

  it('suggests NCF-OCS-G68 for Computer Science in Grades 6–8, and nothing without a subject', () => {
    expect(
      suggestCourseCode({ academicSubject: 'optional_computer_science', gradeLevels: ['8', '6', '7'], curriculumRef: 'CDC_NCF_2076' }),
    ).toBe('NCF-OCS-G68')
    expect(suggestCourseCode({ gradeLevels: ['6'] })).toBe('')
  })

  it('suggests codes for the pilot subjects', () => {
    expect(suggestCourseCode({ academicSubject: 'our_surroundings', gradeLevels: ['1', '3'], curriculumRef: 'CDC_NCF_2076' })).toBe('NCF-SUR-G13')
    expect(suggestCourseCode({ academicSubject: 'general_knowledge', gradeLevels: ['5'], curriculumRef: 'CDC_NCF_2076' })).toBe('NCF-GK-G5')
  })

  it('finds a free code next to a taken one', () => {
    expect(freeCourseCode('NCF-MATH-G68', ['ncf-math-g68', 'NCF-MATH-G68-2'])).toBe('NCF-MATH-G68-3')
    expect(freeCourseCode('NEW', ['OTHER'])).toBe('NEW')
  })

  it('pairs course types with credit types', () => {
    expect(allowedCreditTypes('ap')).toEqual(['ap'])
    expect(defaultCreditType('elective')).toBe('elective')
    expect(defaultCreditType('required')).toBe('academic')
  })

  it('matches grades written differently but keeps PG and NUR apart', () => {
    expect(isSameGrade('Class 7', '7')).toBe(true)
    expect(isSameGrade('PG', 'NUR')).toBe(false)
  })

  it('reads zero-padded grades from older courses as the grade they name', () => {
    expect(isSameGrade('06', '6')).toBe(true)
    expect(isSameGrade('06', 'Class 6')).toBe(true)
    expect(isSameGrade('06', '7')).toBe(false)
  })
})
