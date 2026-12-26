import { describe, expect, it } from 'vitest'
import { drawnGradeLines } from '../drawn'
import type { GradeRow } from '../grades'

const row = (code: string, classes: string[], students: number, teacher: string | null = 'Grace Rivera'): GradeRow => ({
  code,
  name: `Grade ${code}`,
  classrooms: classes.map((short) => ({ sectionId: `${code}${short}`, short, name: short, students: 0, hasTeacher: !!teacher, teacherName: teacher })),
  groups: classes.map((short) => ({ key: short, short, students: 0, hasTeacher: !!teacher, sectionIds: [`${code}${short}`], uneven: false })),
  students,
  shift: null,
})

describe('drawnGradeLines', () => {
  it('gives a one-class grade its own line with the teacher', () => {
    const lines = drawnGradeLines([row('1', ['A'], 16), row('2', ['A'], 17, null)])
    expect(lines.map((l) => [l.key, l.students, l.teacher, l.missingTeacher])).toEqual([
      ['1', 16, 'Grace Rivera', false],
      ['2', 17, null, true],
    ])
  })

  it('shares a line between neighbours with the same classes, never past a different grade', () => {
    const lines = drawnGradeLines([row('3', ['A', 'B'], 30), row('4', ['A', 'B'], 33), row('5', ['A', 'B', 'C'], 50), row('6', ['A', 'B'], 31)])
    expect(lines.map((l) => [l.grades.map((g) => g.code), l.students])).toEqual([
      [['3', '4'], 63],
      [['5'], 50],
      [['6'], 31],
    ])
  })
})
