import { describe, expect, it } from 'vitest'
import { buildCurriculum, filterCurriculum, type CurriculumCourseIn, type CurriculumSectionIn } from '../courses-model'

const course = (courseId: string, courseName: string, gradeLevels: string[], extra: Partial<CurriculumCourseIn> = {}): CurriculumCourseIn => ({
  courseId,
  courseName,
  courseCode: courseId.toUpperCase(),
  gradeLevels,
  periodsPerWeek: 5,
  isActive: true,
  ...extra,
})
const section = (courseId: string | null, gradeLevel: string, sectionNumber: string, teacher?: [string, string]): CurriculumSectionIn => ({
  courseId,
  gradeLevel,
  sectionNumber,
  primaryTeacherId: teacher?.[0],
  primaryTeacherName: teacher?.[1],
})

describe('buildCurriculum', () => {
  const courses = [
    course('eng7', 'English', ['7']),
    course('cmp7', 'Computer', ['7']),
    course('eng8', 'English', ['8']),
    course('sci9', 'Science', ['9', '10']),
    course('old', 'Old drawing', ['7'], { isActive: false }),
  ]
  const sections = [
    section(null, '7', 'A'),
    section(null, '7', 'B'),
    section('eng7', '7', 'A', ['t1', 'Gita Shah']),
    section('eng7', '7', 'B', ['t1', 'Gita Shah']),
    section('cmp7', '7', 'A'),
    section('eng8', '8', '8A', ['t2', 'Ram Thapa']),
    section('sci9', '9', 'A', ['t3', 'Sita Gurung']),
    section('sci9', '10', 'A', ['t4', 'Dil Karki']),
  ]
  const c = buildCurriculum(courses, sections)

  it('puts each course under every grade it serves, in grade order', () => {
    expect(c.groups.map((g) => g.grade)).toEqual(['7', '8', '9', '10'])
    expect(c.groups[0]!.rows.map((r) => r.name)).toEqual(['English', 'Computer'])
    expect(c.groups[2]!.band).toBe('sec')
  })

  it("names each grade's classes from the year's sections", () => {
    expect(c.groups[0]!.letters).toEqual(['A', 'B'])
    expect(c.groups[1]!.letters).toEqual(['A'])
  })

  it("takes the teacher from the course's sections in that grade, once each", () => {
    expect(c.groups[0]!.rows[0]!.teachers).toEqual([{ id: 't1', name: 'Gita Shah' }])
    expect(c.groups[0]!.rows[1]!.teachers).toEqual([])
    expect(c.groups[2]!.rows[0]!.teachers.map((t) => t.name)).toEqual(['Sita Gurung'])
    expect(c.groups[3]!.rows[0]!.teachers.map((t) => t.name)).toEqual(['Dil Karki'])
  })

  it('counts active courses, grades and the courses without a teacher; inactive ones sit apart', () => {
    expect(c.facts).toEqual({ courses: 4, grades: 4, withoutTeacher: 1, curriculumRef: null })
    expect(c.inactive.map((r) => r.courseId)).toEqual(['old'])
  })

  it('names the framework only when every course that names one agrees', () => {
    expect(buildCurriculum([course('a', 'A', ['1'], { curriculumRef: 'CDC_NCF_2076' }), course('b', 'B', ['1'])], []).facts.curriculumRef).toBe('CDC_NCF_2076')
    expect(buildCurriculum([course('a', 'A', ['1'], { curriculumRef: 'CDC_NCF_2076' }), course('b', 'B', ['1'], { curriculumRef: 'CCSS' })], []).facts.curriculumRef).toBeNull()
  })

  it('searches names and codes, and narrows to a band', () => {
    expect(filterCurriculum(c, { query: 'cmp' }).groups.map((g) => g.grade)).toEqual(['7'])
    expect(filterCurriculum(c, { query: 'english' }).groups.map((g) => g.grade)).toEqual(['7', '8'])
    const sec = filterCurriculum(c, { band: 'sec' })
    expect(sec.groups.map((g) => g.grade)).toEqual(['9', '10'])
    expect(sec.inactive).toEqual([])
    expect(filterCurriculum(c, { band: 'lower' }).inactive.map((r) => r.courseId)).toEqual(['old'])
  })
})
