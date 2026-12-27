import { describe, expect, it } from 'vitest'
import { gradeRuns, gridCell, vacancies } from './course-grid'

const math = { courseId: 'm', courseName: 'Math', gradeLevels: ['6', '8'] }
const sections = [
  { courseId: 'm', gradeLevel: '8', sectionName: '8 B', primaryTeacherName: 'Claire Greene' },
  { courseId: 'm', gradeLevel: '8', sectionName: '8 A', primaryTeacherName: 'Paige Young' },
]

describe('the course grid', () => {
  it('names one teacher, splits by section when they differ, and marks a gap', () => {
    expect(gridCell(math, '7', sections)).toEqual({ kind: 'none' })
    expect(gridCell(math, '6', sections)).toEqual({ kind: 'vacant' })
    expect(gridCell(math, '8', sections)).toMatchObject({ kind: 'split', lines: [{ sections: ['8 A'], teacher: 'Paige Young' }, { sections: ['8 B'], teacher: 'Claire Greene' }] })
    expect(gridCell(math, '8', [sections[0]!])).toEqual({ kind: 'one', teacher: 'Claire Greene' })
    expect(vacancies([math], ['6', '7', '8'], sections)).toBe(1)
  })

  it('places a section with no grade of its own by its course, or by the grade its number names', () => {
    const one = { courseId: 'e', courseName: 'English', gradeLevels: ['7'] }
    expect(gridCell(one, '7', [{ courseId: 'e', sectionName: '7 A', primaryTeacherName: 'Ryan Doyle' }])).toEqual({ kind: 'one', teacher: 'Ryan Doyle' })
    const two = [{ courseId: 'm', sectionNumber: '8 B', courseName: 'Math', primaryTeacherName: 'Claire Greene' }]
    expect(gridCell(math, '8', two)).toEqual({ kind: 'one', teacher: 'Claire Greene' })
    expect(gridCell(math, '6', two)).toEqual({ kind: 'vacant' })
    expect(vacancies([math], ['6', '8'], two)).toBe(1)
  })

  it('cuts the grades in use into runs of five from the top', () => {
    const grades = ['1', '2', '3', '4', '5', '6', '7']
    expect(gradeRuns(grades, [{ courseId: 'a', courseName: 'A', gradeLevels: grades }])).toEqual([['1', '2'], ['3', '4', '5', '6', '7']])
  })
})
