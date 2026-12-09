/**
 * The real-scale school (Round 4): 13 grades, 116 classrooms, 610 students.
 *
 * The parity school (parity-school.ts) has one classroom per grade, which hides
 * every layout that grows with the number of classrooms. This one is shaped like
 * the pilot schools: Nursery to Grade 10, two homerooms per grade that keep the
 * daily register, and nine subject classrooms in each of Grades 1 to 10.
 *
 * Section rows carry no grade (the section contract has none): the grade comes
 * from the classroom's course, as in production. Names are real-shaped
 * ("Grade 7 B", "Mathematics 7"), so nothing can lean on a name pattern either.
 *
 * Finance stays on the parity figures; this fixture is about classrooms and grades.
 */

import { PARITY_IDS, type ParityStudent } from './parity-school'

/** The school's grades, in school order. */
export const LARGE_GRADES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const

/** Students per grade, in school order (sums to 610). */
export const LARGE_GRADE_COUNTS: readonly number[] = [40, 42, 44, 48, 48, 50, 50, 50, 48, 48, 46, 48, 48]

const SUBJECTS = ['English', 'Nepali', 'Mathematics', 'Science', 'Social Studies', 'Computer', 'Health and PE', 'Moral Education', 'Optional Mathematics'] as const

export interface LargeRoom {
  sectionId: string
  courseId: string
  courseName: string
  /** The classroom's name as the school writes it. */
  name: string
  sectionNumber: string
  /** The grade, from the course (never on the section row). */
  grade: string
  students: number
  /** Present today, or null when attendance is not taken (always null for a subject classroom). */
  present: number | null
  /** Homerooms keep the daily register; subject classrooms do not. */
  homeroom: boolean
  primaryTeacherId: string
}

const gradeLabel = (g: string) => (/^\d+$/.test(g) ? `Grade ${g}` : g)
const pad = (n: number, w = 3) => String(n).padStart(w, '0')

/** Teachers the classrooms cycle through (staff-001 … staff-016 are the parity teachers). */
const TEACHERS = Array.from({ length: 16 }, (_, i) => `staff-${pad(i + 1)}`)

/** The multi-role user's staff record: Principal and Teacher, teaching three classrooms. */
export const LARGE_PRINCIPAL_TEACHER_STAFF_ID = 'staff-001'

export const LARGE_ROOMS: readonly LargeRoom[] = (() => {
  const rooms: LargeRoom[] = []
  let n = 0
  const next = () => ++n
  LARGE_GRADES.forEach((grade, g) => {
    const count = LARGE_GRADE_COUNTS[g]
    const halves = [Math.ceil(count / 2), Math.floor(count / 2)]
    ;['A', 'B'].forEach((letter, h) => {
      const i = next()
      const students = halves[h]
      // About two homerooms in three have attendance taken by mid-morning.
      const taken = i % 3 !== 0
      rooms.push({
        sectionId: `sec-${i}`,
        courseId: `course-${i}`,
        courseName: `${gradeLabel(grade)} homeroom`,
        name: `${gradeLabel(grade)} ${letter}`,
        sectionNumber: letter,
        grade,
        students,
        present: taken ? students - (i % 4) : null,
        homeroom: true,
        primaryTeacherId: TEACHERS[i % TEACHERS.length],
      })
    })
    if (g < 3) return
    SUBJECTS.forEach((subject) => {
      const i = next()
      rooms.push({
        sectionId: `sec-${i}`,
        courseId: `course-${i}`,
        courseName: `${subject} ${grade}`,
        name: `${subject} ${grade}`,
        sectionNumber: 'A',
        grade,
        students: count,
        present: null,
        homeroom: false,
        primaryTeacherId: TEACHERS[i % TEACHERS.length],
      })
    })
  })
  // The multi-role user teaches three subject classrooms; nobody else is their teacher there.
  const mine = rooms.filter((r) => !r.homeroom && ['Mathematics 9', 'Mathematics 10', 'Optional Mathematics 10'].includes(r.name))
  for (const r of mine) r.primaryTeacherId = LARGE_PRINCIPAL_TEACHER_STAFF_ID
  for (const r of rooms) if (!mine.includes(r) && r.primaryTeacherId === LARGE_PRINCIPAL_TEACHER_STAFF_ID) r.primaryTeacherId = TEACHERS[1]
  return rooms
})()

const FIRST = ['Aarav', 'Asha', 'Bibek', 'Bhawana', 'Chandra', 'Deepa', 'Dipesh', 'Gita', 'Hari', 'Ishwor', 'Kabita', 'Laxmi', 'Manish', 'Nisha', 'Prakash', 'Rina', 'Sagar', 'Sita', 'Suman', 'Usha', 'Anish', 'Pooja', 'Roshan', 'Srijana']
const LAST = ['Karki', 'Thapa', 'Magar', 'Rai', 'Gurung', 'Shrestha', 'Tamang', 'Adhikari', 'Bista', 'Pokharel', 'Subedi', 'Rana', 'Poudel', 'Khadka', 'Limbu', 'Sherpa']

/** 610 students, homeroom by homeroom, sorted by name like the API's `sort=name`. */
export const LARGE_STUDENTS: ParityStudent[] = (() => {
  const rows: ParityStudent[] = []
  let i = 0
  for (const room of LARGE_ROOMS.filter((r) => r.homeroom)) {
    for (let k = 0; k < room.students; k++, i++) {
      const firstName = FIRST[(i * 7) % FIRST.length]
      const lastName = LAST[(i * 11) % LAST.length]
      rows.push({
        id: `stu-${pad(i + 1)}`,
        studentId: `stu-${pad(i + 1)}`,
        schoolId: PARITY_IDS.schoolId,
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`,
        gradeLevel: room.grade,
        currentGradeLevel: room.grade,
        sectionName: room.name,
        studentNumber: pad(i + 1, 4),
        status: 'active',
        familyId: `fam-${pad(Math.floor(i / 1.6) + 1)}`,
      })
    }
  }
  return rows.sort((a, b) => a.fullName.localeCompare(b.fullName) || a.id.localeCompare(b.id))
})()

export const LARGE = {
  grades: LARGE_GRADES.length,
  classrooms: LARGE_ROOMS.length,
  homerooms: LARGE_ROOMS.filter((r) => r.homeroom).length,
  enrolled: LARGE_STUDENTS.length,
  classroomsTaken: LARGE_ROOMS.filter((r) => r.present !== null).length,
  marked: LARGE_ROOMS.reduce((a, r) => a + (r.present === null ? 0 : r.students), 0),
  presentToday: LARGE_ROOMS.reduce((a, r) => a + (r.present ?? 0), 0),
} as const

/** Students and attendance per grade, in school order: what a by-grade read answers. */
export function largeByGrade(): Array<{ grade: string; enrolled: number; recorded: number; present: number }> {
  return LARGE_GRADES.map((grade) => {
    const rooms = LARGE_ROOMS.filter((r) => r.homeroom && r.grade === grade)
    return {
      grade,
      enrolled: rooms.reduce((a, r) => a + r.students, 0),
      recorded: rooms.reduce((a, r) => a + (r.present === null ? 0 : r.students), 0),
      present: rooms.reduce((a, r) => a + (r.present ?? 0), 0),
    }
  })
}
