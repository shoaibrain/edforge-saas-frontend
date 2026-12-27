/**
 * Which class a classroom belongs to. A school's classrooms are one subject each
 * ("Science, Grade 10"); the wall's rows are classes: the classrooms of one grade
 * that share a section letter, by the server's own rule.
 */
import { namedGrade, sectionLetter } from '@edforge/types'

export interface ClassOf {
  /** "10", or "10 B" where the grade has sections. */
  name: string
  grade: string
}

export interface Classroom {
  sectionId: string
  gradeLevel?: string
  sectionNumber?: string
  courseId?: string
  courseName?: string
}

export function classesOf(rooms: readonly Classroom[], courseGrades: ReadonlyMap<string, readonly string[]>): Map<string, ClassOf> {
  const grades = new Map<string, { sectionId: string; courseId: string; letter: string }[]>()
  for (const r of rooms) {
    const of = r.gradeLevel ? [r.gradeLevel] : (courseGrades.get(r.courseId ?? '') ?? [])
    const grade = of.length > 1 ? namedGrade(r.sectionNumber ?? '', of, r.courseName) : of[0]
    if (!grade) continue
    const list = grades.get(grade) ?? []
    list.push({ sectionId: r.sectionId, courseId: r.courseId ?? r.sectionId, letter: sectionLetter(r.sectionNumber ?? '', grade, r.courseName) })
    grades.set(grade, list)
  }
  const out = new Map<string, ClassOf>()
  for (const [grade, list] of grades) {
    // A section is shared by courses, or repeats one. Three or more longer codes, one to a course each, are subject
    // codes. A single letter is always a section: a teacher reads only their own classrooms, one of each.
    const pairs = new Set(list.map((r) => `${r.letter}\n${r.courseId}`)).size
    const letters = new Set(list.map((r) => r.letter))
    const codes = letters.size > 2 && letters.size === pairs && new Set(list.map((r) => r.courseId)).size === pairs && [...letters].every((l) => l.length > 1)
    for (const r of list) out.set(r.sectionId, { grade, name: codes || !r.letter ? grade : `${grade} ${r.letter}` })
  }
  return out
}
