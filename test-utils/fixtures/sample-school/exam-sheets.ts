/**
 * The sample school's exam papers and score sheets, as the approved exam pages draw them: the winter
 * term schedule (Exam), and Unit test 2 being scored (Check scores' register and the teacher's view).
 *
 * The drawings show Grades 6 to 8 of the schedule and count 31 papers over Grades 6 to 12; to reach that
 * count Grades 11 and 12 sit English, Math and Science only.
 *
 * Test only: never import this from application code.
 */

import type { CourseResponseDto, ExamCourseResponseDto, ExamScoreResponseDto, ScoreChangeRequestResponseDto, ScoreSheetResponseDto } from '@aibrains/shared-types'
import { SAMPLE, classByKey, enrollmentDto, relatedId, staffNamed, studentNamed, studentsOf, userIdOf } from '.'
import { at, courseDto, lessonSectionDto, lessonsOf } from './day'
import { SAMPLE_EXAMS } from './exams'
import { SCIENCE_PAPER, SCIENCE_SCORES } from './scores'

export const WINTER_EXAM = SAMPLE_EXAMS.find((e) => e.examName === 'Winter term exams')!
export const UNIT_TEST = SAMPLE_EXAMS.find((e) => e.examName === 'Unit test 2' && e.status === 'in_progress')!

const AREAS = { English: 'english_language_arts', Spanish: 'world_languages', Math: 'mathematics', Science: 'science', History: 'social_studies', Computing: 'technology' } as const
type Subject = keyof typeof AREAS
const PARTS = [{ code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 45 }, { code: 'practical', label: 'Practical', fullMarks: 25, passMarks: 15 }]
const stamp = { version: 1, createdAt: at(SAMPLE.year.startDate, '08:00'), updatedAt: at(SAMPLE.year.startDate, '08:00') }

const TIMETABLED = new Set(SAMPLE.classes.flatMap((c) => lessonsOf(c.key)).map((l) => courseDto(l).courseId))
const classesOf = (grade: string) => SAMPLE.classes.filter((c) => c.gradeLevel === grade)
/** The course of a subject in a grade: the one its timetabled classroom teaches, else its own. */
const lessonFor = (grade: string, subject: Subject) => classesOf(grade).flatMap((c) => lessonsOf(c.key)).find((l) => l.subject === subject)
const courseId = (grade: string, subject: Subject) => {
  const lesson = lessonFor(grade, subject)
  return lesson ? courseDto(lesson).courseId : relatedId(SAMPLE.school.id, `c9${grade.padStart(2, '0')}${String(Object.keys(AREAS).indexOf(subject)).padStart(4, '0')}`)
}

const paper = (examId: string, n: number, grade: string, subject: Subject, extra: Partial<ExamCourseResponseDto>): ExamCourseResponseDto => ({
  examCourseId: relatedId(examId, `e9${String(n).padStart(6, '0')}`), examId, schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id,
  courseId: courseId(grade, subject), courseName: subject, courseCode: `${subject.slice(0, 4).toUpperCase()}-${grade}`, subjectArea: AREAS[subject],
  maxMarks: 100, passingMarks: 60, ...stamp, ...extra,
})

/** One subject a day; Grades 6 to 8 in the afternoon, 9 to 12 in the morning. */
const DAYS: ReadonlyArray<readonly [string, Subject]> = [['2027-02-12', 'English'], ['2027-02-16', 'Math'], ['2027-02-17', 'Spanish'], ['2027-02-18', 'Science'], ['2027-02-22', 'History']]
export const WINTER_PAPERS: readonly ExamCourseResponseDto[] = DAYS.flatMap(([date, subject]) =>
  ['6', '7', '8', '9', '10', '11', '12']
    .filter((grade) => !(['11', '12'].includes(grade) && ['Spanish', 'History'].includes(subject)))
    .map((grade) => ({ date, subject, grade })),
).map(({ date, subject, grade }, i) => paper(WINTER_EXAM.examId, i + 1, grade, subject, { sittingDate: date, ...(Number(grade) > 8 ? { startTime: '10:00', endTime: '12:30' } : { startTime: '13:00', endTime: '15:30' }) }))

const SUBJECTS: readonly Subject[] = ['English', 'Spanish', 'Math', 'Science', 'History', 'Computing']
const UNIT_GRADES = ['8', '9', '10']
/** Science in Grade 10 is the paper Enter scores is drawn on; it keeps its own record and leads the list. */
export const UNIT_PAPERS: readonly ExamCourseResponseDto[] = [
  SCIENCE_PAPER,
  ...UNIT_GRADES.flatMap((grade) => SUBJECTS.map((subject) => ({ grade, subject })))
    .filter((p) => !(p.grade === '10' && p.subject === 'Science'))
    .map(({ grade, subject }, i) => paper(UNIT_TEST.examId, i + 2, grade, subject, { sittingDate: '2027-01-28', ...(subject === 'Science' && { components: PARTS }) })),
]
const unitPaper = (grade: string, subject: Subject) =>
  grade === '10' && subject === 'Science' ? SCIENCE_PAPER : UNIT_PAPERS.find((p) => p !== SCIENCE_PAPER && p.courseCode === `${subject.slice(0, 4).toUpperCase()}-${grade}`)!

/** The classroom a paper's sheet belongs to: the timetabled one where the school draws it. */
export const sheetSectionId = (classKey: string, subject: Subject) => {
  const lesson = lessonsOf(classKey).find((l) => l.subject === subject)
  return lesson ? lessonSectionDto(lesson).sectionId : relatedId(classByKey(classKey).id, `bf${String(SUBJECTS.indexOf(subject)).padStart(6, '0')}`)
}

/** The class list of a sheet whose classroom the school's timetable doesn't draw. */
export function sheetRoster(sectionId: string) {
  for (const c of SAMPLE.classes)
    for (const subject of SUBJECTS)
      if (sheetSectionId(c.key, subject) === sectionId) {
        const students = studentsOf(classByKey(c.key)).map((s) => ({ studentId: s.id, studentName: `${s.firstName} ${s.lastName}`, studentNumber: s.studentNumber }))
        return { sectionId, students, totalCount: students.length }
      }
  return undefined
}

/**
 * Check scores' register, a row a class and a column a subject in the order above: C checked,
 * I sent for checking, M being scored, X not started.
 */
const CLASSES = ['8A', '8B', '8C', '9A', '9B', '9C', '10A', '10B', '10C']
const REGISTER = ['CCCICC', 'CCCCCC', 'CCMCCC', 'CCCCIC', 'CICCMC', 'CCCCCX', 'CCCMCC', 'CCMCCX', 'CICCCX']
const CHECKER = 'Daniel Okafor'
const TEACHERS = ['Angelina Turner', 'Brenda Shepherd', 'Stuart Bennett', 'Walter Lawson', 'Paul Rivera', 'Dominic Cooper']
const by = (name: string) => userIdOf(staffNamed(name))
const teacherOf = (classKey: string, subject: Subject) => lessonsOf(classKey).find((l) => l.subject === subject)?.teacher ?? TEACHERS[SUBJECTS.indexOf(subject)]
const SENT: Record<string, string> = { '8A Science': at('2027-02-09', '15:12') }
const CHECKED: Record<string, string> = { '8B Math': at('2027-02-08', '14:00'), '9B Math': at('2027-02-08', '14:10') }

/** Who may do what, as the server rules: checking is the vice principal's and up, locking the principal's and the admin's. */
function allowed(persona: string | undefined, state: ScoreSheetResponseDto['state'], teaches: boolean): ScoreSheetResponseDto['allowed'] {
  const teacher = persona === 'teacher'
  if (teacher && !teaches) return []
  const checks = !teacher
  if (state === 'entering') return ['edit', 'submit']
  if (state === 'submitted') return checks ? ['return', 'check'] : []
  if (state === 'checked') return persona === 'vice-principal' || teacher ? ['request_change'] : ['lock', 'request_change']
  return []
}

/** The names edforge's sheet reads send beside their ids, ahead of the published types. */
type NamedSheet = ScoreSheetResponseDto & { teachers?: { staffId: string; name: string }[]; submittedByName?: string; checkedByName?: string }

export function unitSheets(persona: string | undefined): NamedSheet[] {
  return CLASSES.flatMap((classKey, row) => SUBJECTS.flatMap((subject, col) => {
    const cell = REGISTER[row][col]
    const c = classByKey(classKey)
    const ec = unitPaper(c.gradeLevel, subject)
    const state = cell === 'C' ? 'checked' : cell === 'I' ? 'submitted' : 'entering'
    const who = `${classKey} ${subject}`
    const size = c.size
    const scored = cell === 'X' ? 0 : cell === 'M' ? Math.round(size * (0.4 + ((row + col) % 5) / 10)) : size
    const parts = subject === 'Science' ? PARTS : [{ code: 'whole', label: undefined }]
    return parts.map(({ code, label }): NamedSheet => {
      // The drawn figures: 10 A Science has 12 in Theory and 16 in Practical; 8 A Science one student absent.
      const entered = who === '10A Science' ? (code === 'theory' ? 12 : 16) : who === '8A Science' ? size - 1 : scored
      const submittedAt = SENT[who] ?? at('2027-02-09', '11:00')
      const checkedAt = CHECKED[who] ?? at('2027-02-09', '16:00')
      const submittedBy = by(teacherOf(classKey, subject))
      return {
        examId: UNIT_TEST.examId, examCourseId: ec.examCourseId, courseId: ec.courseId, courseName: subject, sectionId: sheetSectionId(classKey, subject), sectionName: `${c.gradeLevel} ${c.section}`,
        part: code, ...(label && { partLabel: label }), state, version: state === 'entering' ? 0 : state === 'submitted' ? 1 : 2,
        ...(state !== 'entering' && { submittedBy, submittedByName: teacherOf(classKey, subject), submittedAt }),
        ...(state === 'checked' && { checkedBy: by(CHECKER), checkedByName: CHECKER, checkedAt }),
        teachers: [{ staffId: staffNamed(teacherOf(classKey, subject)).id, name: teacherOf(classKey, subject) }],
        ...(state !== 'entering' && { updatedBy: state === 'checked' ? by(CHECKER) : submittedBy, updatedAt: state === 'checked' ? checkedAt : submittedAt }),
        progress: { students: size, entered, notTaking: 0, missing: size - entered },
        pendingChangeRequests: who === '8B English' ? 1 : 0,
        allowed: allowed(persona, state, teacherOf(classKey, subject) === 'Claire Greene'),
        history: state === 'entering' ? [] : [
          { action: 'submit', from: 'entering', to: 'submitted', by: submittedBy, at: submittedAt },
          ...(state === 'checked' ? [{ action: 'check' as const, from: 'submitted' as const, to: 'checked' as const, by: by(CHECKER), at: checkedAt }] : []),
        ],
      }
    })
  }))
}

const row = (ec: ExamCourseResponseDto, classKey: string, i: number, rawScore: number, componentScores?: Record<string, number>): ExamScoreResponseDto => {
  const s = studentsOf(classByKey(classKey))[i]
  const teacher = by(teacherOf(classKey, ec.courseName as Subject))
  const when = at('2027-02-09', '15:00')
  return {
    examScoreId: relatedId(s.id, `ea${ec.examCourseId.slice(2, 8)}`), examId: UNIT_TEST.examId, examCourseId: ec.examCourseId, enrollmentId: enrollmentDto(s).enrollmentId, schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id, studentId: s.id,
    rawScore, ...(componentScores && { componentScores }), status: 'entered', enteredBy: teacher, enteredAt: when, version: 1, createdAt: when, updatedAt: when,
  }
}

/** Science in Grade 8 A, the paper Check scores opens: the sixth student was absent, so sixteen have a score. */
export const SCIENCE_8A_SCORES: readonly ExamScoreResponseDto[] = Array.from({ length: 17 }, (_, i) => i)
  .filter((i) => i !== 5)
  .map((i) => {
    const theory = i === 10 ? 7 : i === 6 ? 48 : 46 + ((i * 37) % 29) + (i % 7 === 3 ? 0.5 : 0)
    const practical = i === 15 ? 0 : 15 + ((i * 11) % 10)
    return row(unitPaper('8', 'Science'), '8A', i, theory + practical, { theory, practical })
  })

/** The one score a teacher asks to change after it was checked: Penelope Cooper's English, 41 to 46. */
const ASKED = row(unitPaper('8', 'English'), '8B', studentsOf(classByKey('8B')).findIndex((s) => s.id === studentNamed('Penelope Cooper').id), 41)

export const UNIT_SCORES: readonly ExamScoreResponseDto[] = [...SCIENCE_SCORES, ...SCIENCE_8A_SCORES, ASKED]

export const UNIT_CHANGE_REQUESTS: readonly (ScoreChangeRequestResponseDto & { requestedByName?: string })[] = [{
  requestId: relatedId(ASKED.examScoreId, 'ec000001'), examId: UNIT_TEST.examId, examCourseId: ASKED.examCourseId, enrollmentId: ASKED.enrollmentId, studentId: ASKED.studentId,
  sectionIds: [sheetSectionId('8B', 'English')], parts: ['whole'], examScoreId: ASKED.examScoreId,
  current: { rawScore: 41, version: 1 }, proposed: { rawScore: 46 }, reason: 'Missed question 9 in the total.', status: 'pending',
  requestedBy: by('Angelina Turner'), requestedByName: 'Angelina Turner', requestedAt: at(SAMPLE.now.date, '10:05'), version: 1,
}]

/** The courses of papers no timetabled classroom teaches, so every paper's grade can be read from the course list. */
export const EXAM_ONLY_COURSES: readonly CourseResponseDto[] = [...new Map([...WINTER_PAPERS, ...UNIT_PAPERS].map((p) => [p.courseId, p])).values()]
  .filter((p) => !TIMETABLED.has(p.courseId))
  .map((p) => ({
    courseId: p.courseId, schoolId: SAMPLE.school.id, tenantId: SAMPLE.tenant.id, courseCode: p.courseCode!, courseName: p.courseName!, gradeLevels: [p.courseCode!.split('-')[1]!],
    credits: 1, subjectArea: p.subjectArea!, courseType: 'required', requirement: 'compulsory', typicalDuration: 'year', isActive: true, archived: false, academicYearId: SAMPLE.year.id, ...stamp,
  }))
