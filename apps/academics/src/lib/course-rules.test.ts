import { describe, expect, it } from 'vitest'
import { PABSON_COURSE_CATALOG } from '@aibrains/shared-types'
import {
  allowedCreditTypes,
  defaultCreditType,
  findPossibleDuplicates,
  freeCourseCode,
  gradesOutsideBand,
  isSameGrade,
  subjectGradeBand,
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

  it('finds a free code next to a taken one', () => {
    expect(freeCourseCode('NCF-MATH-G68', ['ncf-math-g68', 'NCF-MATH-G68-2'])).toBe('NCF-MATH-G68-3')
    expect(freeCourseCode('NEW', ['OTHER'])).toBe('NEW')
  })

  it('pairs course types with credit types', () => {
    expect(allowedCreditTypes('ap')).toEqual(['ap'])
    expect(defaultCreditType('elective')).toBe('elective')
    expect(defaultCreditType('required')).toBe('academic')
  })

  it('reads PABSON bands and stays quiet for GENERIC', () => {
    expect(subjectGradeBand('optional_mathematics', 'PABSON')).toEqual(['9', '10'])
    expect(subjectGradeBand('physics', 'PABSON')).toEqual(['11', '12'])
    expect(subjectGradeBand('physics', 'GENERIC')).toBeNull()
    expect(gradesOutsideBand(['8', '9'], ['9', '10'])).toEqual(['8'])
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

  it('finds active look-alikes that share a grade', () => {
    const courses = [
      { courseId: 'a', courseCode: 'MATH-08476', courseName: 'Algebra I', gradeLevels: ['6', '7'] },
      { courseId: 'b', courseCode: 'OLD', courseName: 'algebra  i', gradeLevels: ['6'], isActive: false },
      { courseId: 'c', courseCode: 'G9', courseName: 'Algebra I', gradeLevels: ['9'] },
    ]
    expect(findPossibleDuplicates(' Algebra I ', ['7'], courses).map((c) => c.courseCode)).toEqual(['MATH-08476'])
    expect(findPossibleDuplicates('Algebra I', ['7'], courses, 'a')).toEqual([])
  })
})
