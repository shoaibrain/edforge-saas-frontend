/** Check marks (AC-10): each paper by class from enrolments and saved marks. */
import { describe, expect, it } from 'vitest'
import { checkDesk } from '../check-desk'

const paper = (id: string, courseId: string) => ({ examCourseId: id, courseId, maxMarks: 100, passingMarks: 40 }) as never
const course = (courseId: string, courseName: string, grade: string) => ({ courseId, courseName, gradeLevels: [grade] }) as never
const kid = (id: string, grade: string, sectionId: string, status = 'active') => ({ enrollmentId: id, gradeLevel: grade, sectionId, status }) as never

describe('checkDesk', () => {
  const input = {
    papers: [paper('p7s', 'c7s'), paper('p7m', 'c7m'), paper('p8s', 'c8s')],
    courses: [course('c7s', 'Science', '7'), course('c7m', 'Maths', '7'), course('c8s', 'Science', '8')],
    grades: ['8', '7'],
    gradeOrder: ['7', '8'],
    enrollments: [kid('a', '7', 's7a'), kid('b', '7', 's7a'), kid('c', '7', 's7b'), kid('d', '8', 's8'), kid('gone', '8', 's8', 'withdrawn')],
    sectionNames: new Map([['s7a', 'A'], ['s7b', 'B'], ['s8', 'A']]),
    scores: new Map([
      ['p7s', new Map([['a', 1], ['b', 1], ['c', 1]])],
      ['p7m', new Map([['a', 1]])],
    ]),
  }

  it('names a class by its section only when the grade has more than one, in grade order', () => {
    const desk = checkDesk(input)
    expect(desk.subjects).toEqual(['Science', 'Maths'])
    expect(desk.rows.map((r) => [r.grade, r.section])).toEqual([['7', 'A'], ['7', 'B'], ['8', null]])
  })

  it('reads each cell as in, being marked or not started, and counts them', () => {
    const desk = checkDesk(input)
    expect(desk.rows[0]!.cells.map((c) => c && [c.state, c.entered, c.expected])).toEqual([['in', 2, 2], ['some', 1, 2]])
    expect(desk.rows[1]!.cells.map((c) => c?.state)).toEqual(['in', 'none'])
    expect(desk.rows[2]!.cells.map((c) => c && [c.state, c.expected])).toEqual([['none', 1], null])
    expect(desk).toMatchObject({ total: 5, in: 2, some: 1, none: 2 })
    expect(desk.waitingSections.sort()).toEqual(['s7b', 's8'])
  })
})
