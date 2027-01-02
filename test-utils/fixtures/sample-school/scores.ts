/**
 * The scores of one paper: Science in Grade 10 A, Unit test 2, as the approved Enter scores page draws
 * them. The exam's other papers are not drawn, so they are not held.
 *
 * Test only: never import this from application code.
 */

import type { ExamCourseResponseDto, ExamScoreResponseDto, GradingPolicyResponseDto, PromotionRuleResponseDto } from '@aibrains/shared-types'
import { SAMPLE, classByKey, enrollmentDto, relatedId, staffNamed, studentsOf, userIdOf } from '.'
import { at, courseDto, lessonSectionDto, lessonsOf } from './day'
import { SAMPLE_EXAMS } from './exams'

const TODAY = SAMPLE.now.date
const EXAM = SAMPLE_EXAMS.find((e) => e.examName === 'Unit test 2' && e.status === 'in_progress')!
const CLASS = classByKey('10A')
const course = courseDto(lessonsOf('10A').find((l) => l.subject === 'Science')!)
const SAT_ON = '2027-01-28'
const TYPED = at('2027-02-08', '10:41')
/** "Saved 10:42 AM". */
const LAST_SAVED = at(TODAY, '10:42')

export const SCIENCE_PAPER: ExamCourseResponseDto = {
  examCourseId: relatedId(EXAM.examId, 'e9000001'), examId: EXAM.examId, schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id,
  courseId: course.courseId, courseName: course.courseName, courseCode: course.courseCode, subjectArea: course.subjectArea,
  maxMarks: 100, passingMarks: 60, sittingDate: SAT_ON,
  components: [{ code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 45 }, { code: 'practical', label: 'Practical', fullMarks: 25, passMarks: 15 }],
  version: 1, createdAt: at(SAMPLE.year.startDate, '08:00'), updatedAt: at(SAT_ON, '08:00'),
}

/** In class order. Elena Jackson's 7 is the one the page asks about ("7 or 70?"). */
const THEORY = [45, 52, 59, 66.5, 73, 50, 48, 64, 71, 48, 7, 62, 69, 46, 53, 60, 67, 74.5]
const PRACTICAL = 15
/** Theory is in for the first eleven. Leo Morgan, the sixth, was absent, so they have no score. */
const SO_FAR = THEORY.map((_, i) => i).filter((i) => i < 11 && i !== 5)

const score = (i: number, last: boolean): ExamScoreResponseDto => {
  const s = studentsOf(CLASS)[i]
  return {
    examScoreId: relatedId(s.id, 'ea000001'), examId: EXAM.examId, examCourseId: SCIENCE_PAPER.examCourseId, enrollmentId: enrollmentDto(s).enrollmentId, schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id, studentId: s.id,
    rawScore: THEORY[i] + PRACTICAL, componentScores: { theory: THEORY[i], practical: PRACTICAL }, status: 'entered', enteredBy: userIdOf(staffNamed('Claire Greene')), enteredAt: last ? LAST_SAVED : TYPED,
    version: 1, createdAt: last ? LAST_SAVED : TYPED, updatedAt: last ? LAST_SAVED : TYPED,
  }
}
const scores = (rows: readonly number[]) => rows.map((i, n) => score(i, n === rows.length - 1))

/**
 * What the server holds while the page is being filled in. It keeps a score only once every part is in,
 * so the four students (twelfth to fifteenth) with a Practical and no Theory have no row.
 */
export const SCIENCE_SCORES: readonly ExamScoreResponseDto[] = scores(SO_FAR)
/** The `done` state: a score for all eighteen. The server has no "absent" or "on leave" yet, so Leo Morgan and Rosa Hughes have one too. */
export const SCIENCE_SCORES_ALL: readonly ExamScoreResponseDto[] = scores(THEORY.map((_, i) => i))

const letter = (letter: string, minPercentage: number, maxPercentage: number, gpaPoints: number) => ({ letter, minPercentage, maxPercentage, gpaPoints, isPassing: gpaPoints > 0 })
/** A to F, passing at 60. */
export const GRADING_POLICY: GradingPolicyResponseDto = {
  policyId: relatedId(SAMPLE.school.id, 'e7000001'), schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id, policyName: 'Letter grades', gpaScale: '4.0', schemeType: 'letter_gpa',
  letterGrades: [letter('A', 90, 100, 4), letter('B', 80, 89.99, 3), letter('C', 70, 79.99, 2), letter('D', 60, 69.99, 1), letter('F', 0, 59.99, 0)],
  categoryWeights: [], roundingRule: 'nearest', minimumPassingGrade: 60, isDefault: true, isActive: true, createdAt: at(SAMPLE.year.startDate, '08:00'), updatedAt: at(SAMPLE.year.startDate, '08:00'),
}

/** A student moves up with a passing grade in each subject, the same in every grade. */
export const PROMOTION_RULES: PromotionRuleResponseDto[] = SAMPLE.school.gradeLevels.map((gradeLevel, i) => ({
  ruleId: relatedId(SAMPLE.school.id, `e71000${String(i + 1).padStart(2, '0')}`), schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id, gradeLevel, archetypeId: 'GENERIC',
  passingThresholdPct: 60, minAttendancePct: 0, subjectsRequired: [], archetypeDefaulted: false, isActive: true, createdAt: at(SAMPLE.year.startDate, '08:00'), updatedAt: at(SAMPLE.year.startDate, '08:00'),
}))

/** Where Science 10 A's theory marks stand, as the teacher's Classes card draws it: 12 of 18. */
export const SCIENCE_SHEET = {
  examCourseId: SCIENCE_PAPER.examCourseId,
  sectionId: lessonSectionDto(lessonsOf('10A').find((l) => l.subject === 'Science')!).sectionId,
  part: 'theory',
  state: 'entering' as const,
  progress: { students: 18, entered: 12, notTaking: 0, missing: 6 },
  allowed: ['edit', 'submit'],
}

/** The practical part, which another teacher scores: the school's admin may type it for them. */
export function sciencePracticalSheet(persona: string | undefined) {
  return { ...SCIENCE_SHEET, part: 'practical', allowed: persona === 'admin' ? ['edit', 'submit'] : [] }
}
