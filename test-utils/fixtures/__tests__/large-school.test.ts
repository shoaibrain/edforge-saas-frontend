import { describe, expect, it } from 'vitest'
import { LARGE, LARGE_GRADES, LARGE_PRINCIPAL_TEACHER_STAFF_ID, LARGE_ROOMS, LARGE_STUDENTS, largeByGrade } from '../large-school'

describe('the real-scale school fixture', () => {
  it('has 13 grades, 116 classrooms and 610 students', () => {
    expect(LARGE.grades).toBe(13)
    expect(LARGE.classrooms).toBe(116)
    expect(LARGE.enrolled).toBe(610)
    expect(new Set(LARGE_ROOMS.map((r) => r.sectionId)).size).toBe(116)
    expect(new Set(LARGE_STUDENTS.map((s) => s.id)).size).toBe(610)
  })

  it('rolls up by grade in school order, and the rollup adds up', () => {
    const rows = largeByGrade()
    expect(rows.map((r) => r.grade)).toEqual([...LARGE_GRADES])
    expect(rows.reduce((a, r) => a + r.enrolled, 0)).toBe(610)
    expect(rows.reduce((a, r) => a + r.present, 0)).toBe(LARGE.presentToday)
    expect(rows.reduce((a, r) => a + r.recorded, 0)).toBe(LARGE.marked)
  })

  it('gives the multi-role user exactly three classrooms to teach', () => {
    expect(LARGE_ROOMS.filter((r) => r.primaryTeacherId === LARGE_PRINCIPAL_TEACHER_STAFF_ID).map((r) => r.name)).toEqual(['Mathematics 9', 'Mathematics 10', 'Optional Mathematics 10'])
  })

  it('only homerooms keep the daily register', () => {
    expect(LARGE_ROOMS.filter((r) => !r.homeroom).every((r) => r.present === null)).toBe(true)
    expect(LARGE.classroomsTaken).toBeGreaterThan(0)
  })
})
