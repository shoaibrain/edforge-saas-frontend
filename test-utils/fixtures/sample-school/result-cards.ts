/**
 * The published report cards of the fall term exams, Grades 6 to 12, with the marks the approved
 * Results drawing gives each student (its own rule, out of 10, here as marks out of 100).
 *
 * Test only: never import this from application code.
 */

import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { SAMPLE, classByKey, enrollmentDto, name, relatedId, studentsOf } from '.'
import { at } from './day'
import { SAMPLE_EXAMS } from './exams'
import { GRADING_POLICY } from './scores'

export const FALL_EXAMS = SAMPLE_EXAMS.find((e) => e.examName === 'Fall term exams')!

/** The drawing's order of classes: its marks are worked from a class's place in it. */
const CLASSES = ['6A', '6B', '7A', '7B', '8A', '8B', '8C', '9A', '9B', '9C', '10A', '10B', '10C', '11A', '11B', '12A', '12B']
const SUBJECTS = [['English', 'english_language_arts'], ['Spanish', 'world_languages'], ['Math', 'mathematics'], ['Science', 'science'], ['History', 'social_studies']] as const
const LETTERS = ['D', 'D', 'D', 'D', 'C', 'C+', 'B−', 'B', 'B+', 'A−', 'A']
const POINTS = [1, 1, 1, 1, 2, 2.3, 2.7, 3, 3.3, 3.7, 4]

const mark = (c: number, i: number, j: number) => {
  const h = Math.imul(c * 97 + i * 31 + j * 7 + 5, 2654435761) >>> 16
  const base = [9, 7, 8, 6, 8, 7, 9][(i * 5 + c) % 7]
  return Math.max(4, Math.min(10, base + (h % 4) - 1))
}

export const FALL_CARDS: readonly ResultCardResponseDto[] = CLASSES.flatMap((key, c) =>
  studentsOf(classByKey(key)).map((s, i): ResultCardResponseDto => {
    const marks = SUBJECTS.map((_, j) => mark(c, i, j))
    const total = marks.reduce((a, b) => a + b, 0) * 10
    const overall = Math.round(total / 50)
    const published = FALL_EXAMS.publishedAt!
    return {
      cardId: relatedId(s.id, 'ec000001'), tenantId: SAMPLE.tenant.id, schoolId: SAMPLE.school.id, enrollmentId: enrollmentDto(s).enrollmentId, studentId: s.id,
      studentIdentity: { legalName: name(s), gradeLevel: s.gradeLevel },
      examId: FALL_EXAMS.examId, termId: FALL_EXAMS.termId!, academicYearId: SAMPLE.year.id,
      courseScores: SUBJECTS.map(([courseName, subjectArea], j) => ({
        courseId: relatedId(s.classId, `ed00000${j}`), examCourseId: relatedId(FALL_EXAMS.examId, `ee${c.toString(16).padStart(2, '0')}000${j}`), courseName, subjectArea,
        rawScore: marks[j] * 10, maxMarks: 100, grade: LETTERS[marks[j]], gpa: POINTS[marks[j]], isPassing: marks[j] >= 6,
      })),
      totalScore: total, totalMaxMarks: 500, termGpa: Number((marks.reduce((a, m) => a + POINTS[m], 0) / 5).toFixed(2)), overallGrade: LETTERS[overall],
      gradingPolicyName: GRADING_POLICY.policyName, minimumPassingGrade: GRADING_POLICY.minimumPassingGrade,
      isTerminalExam: false, status: 'published', publishedAt: published, version: 2, createdAt: at('2026-11-24', '15:00'), updatedAt: published,
    }
  }),
)
