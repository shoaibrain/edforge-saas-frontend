// Enter scores for Science in Grade 10 A: the figures the approved page draws, in the published shapes.
import {
  enrollmentListResponseSchema,
  examCourseListResponseSchema,
  examListResponseSchema,
  examScoreListResponseSchema,
  gradingPolicyResponseSchema,
  sectionResponseSchema,
  sectionRosterResponseSchema,
} from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE, samplePersona } from '../fixtures/sample-school'
import { sampleRoute } from '../../e2e/fixtures/sample-school'
import { sampleSchoolHandlers } from './sample-school'
import { sampleScenarios } from './sample-school-scenarios'

const S = SAMPLE.school.id
const A = '/api/academics'
const SCREEN = 'academics-classes-marks'
const section = sampleRoute(SCREEN, '$sectionId')

function world(persona: string, state = 'default') {
  const handlers = [...sampleScenarios[`${SCREEN}:${state}`], ...sampleSchoolHandlers({ persona, drawn: true })]
  return (path: string) => getResponse(handlers, new Request(`http://localhost${path}`), { baseUrl: 'http://localhost' })
}
const read = async (persona: string, path: string, state?: string) => (await world(persona, state)(path))?.json()
const exam = async () => {
  const { items } = examListResponseSchema.parse(await read('teacher', `${A}/exams?schoolId=${S}&status=in_progress`))
  expect(items.map((e) => [e.examName, e.gradeLevels])).toEqual([['Unit test 2', ['8', '9', '10']]])
  return items[0].examId
}
const paper = async (id: string) => examCourseListResponseSchema.parse(await read('teacher', `${A}/exams/${id}/courses?schoolId=${S}`)).items[0]
/** Theory by student number, in class order: null where the server holds no score. */
async function ledger(state?: string) {
  const id = await exam()
  const { examCourseId } = await paper(id)
  const { students } = sectionRosterResponseSchema.parse(await read('teacher', `${A}/sections/${section}/students?schoolId=${S}`))
  const { items } = examScoreListResponseSchema.parse(await read('teacher', `${A}/exams/${id}/scores?schoolId=${S}&examCourseId=${examCourseId}&limit=250`, state))
  const enrolled = new Map(enrollmentListResponseSchema.parse(await read('teacher', `${A}/schools/${S}/years/${SAMPLE.year.id}/enrollments?gradeLevel=10`)).items.map((e) => [e.studentId, e.enrollmentId]))
  for (const x of items) expect([x.enrollmentId, x.rawScore]).toEqual([enrolled.get(x.studentId), x.componentScores!.theory + x.componentScores!.practical])
  return students.map((s) => [s.studentName, s.studentNumber, items.find((x) => x.studentId === s.studentId)?.componentScores?.theory ?? null] as const)
}

describe('Enter scores', () => {
  it('opens on Science in Grade 10 A, which Claire Greene teaches', async () => {
    const claire = samplePersona('teacher')
    expect(sectionResponseSchema.parse(await read('teacher', `${A}/sections/${section}?schoolId=${S}`))).toMatchObject({ courseName: 'Science', sectionName: 'Grade 10 A', gradeLevel: '10', sectionNumber: 'A', primaryTeacherId: claire.staffId })
    expect(await read('teacher', `/api/users/${claire.userId}`)).toMatchObject({ staffId: claire.staffId })
  })
  it('the paper: 100 points in two parts, passing at 60, for the course the class takes', async () => {
    const { courseId } = sectionResponseSchema.parse(await read('admin', `${A}/sections/${section}?schoolId=${S}`))
    expect(await paper(await exam())).toMatchObject({
      courseId, courseName: 'Science', maxMarks: 100, passingMarks: 60, sittingDate: '2027-01-28',
      components: [{ code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 45 }, { code: 'practical', label: 'Practical', fullMarks: 25, passMarks: 15 }],
    })
  })
  it('the eighteen in their drawn order, with a score only where both parts are in', async () => {
    expect(await ledger()).toEqual([
      ['Dylan Brooks', 'ID 2022-0708', 45], ['Blake Bennett', 'ID 2023-1004', 52], ['Theo Richardson', 'ID 2023-2040', 59], ['Adrian Powell', 'ID 2024-2854', 66.5], ['Samuel Russell', 'ID 2020-3742', 73],
      ['Leo Morgan', 'ID 2020-4778', null], ['Alice Hamilton', 'ID 2025-5740', 48], ['Colin Barnes', 'ID 2023-6702', 64], ['Amelia Stewart', 'ID 2021-7664', 71], ['Julian Ortiz', 'ID 2026-8626', 48], ['Elena Jackson', 'ID 2024-9588', 7],
      ['Victor Collins', 'ID 2022-0550', null], ['Isaac Lawson', 'ID 2020-1512', null], ['Leah Flores', 'ID 2025-2474', null], ['Aria Rogers', 'ID 2023-3436', null], ['Priya Gray', 'ID 2021-4398', null], ['Zoe Spencer', 'ID 2026-5360', null], ['Rosa Hughes', 'ID 2024-6322', null],
    ])
  })
  it('every one of them is enrolled in Grade 10; Adrian Powell left the day after the paper, so an enrolled-only read misses them', async () => {
    const path = `${A}/schools/${S}/years/${SAMPLE.year.id}/enrollments?gradeLevel=10`
    const rows = enrollmentListResponseSchema.parse(await read('teacher', path)).items
    expect([...new Set(rows.map((e) => e.gradeLevel))]).toEqual(['10'])
    const { students } = sectionRosterResponseSchema.parse(await read('teacher', `${A}/sections/${section}/students?schoolId=${S}`))
    const enrolled = new Set(enrollmentListResponseSchema.parse(await read('teacher', `${path}&status=enrolled`)).items.map((e) => e.studentId))
    expect(students.filter((s) => !enrolled.has(s.studentId)).map((s) => s.studentName)).toEqual(['Adrian Powell'])
    expect(students.every((s) => rows.some((e) => e.studentId === s.studentId))).toBe(true)
  })
  it('none in the empty state, all eighteen once done, and a failed read', async () => {
    expect((await ledger('empty')).every(([, , theory]) => theory === null)).toBe(true)
    expect((await ledger('done')).slice(-4).map(([, , theory]) => theory)).toEqual([53, 60, 67, 74.5])
    expect((await world('teacher', 'error')(`${A}/exams/${await exam()}/scores?schoolId=${S}`))?.status).toBe(500)
  })
  it('letters A to F, passing at 60', async () => {
    const [policy, ...others] = gradingPolicyResponseSchema.array().parse(await read('teacher', `${A}/grading-policies?schoolId=${S}`))
    expect(others).toEqual([])
    expect([policy.minimumPassingGrade, policy.letterGrades.map((g) => [g.letter, g.minPercentage, g.gpaPoints])]).toEqual([60, [['A', 90, 4], ['B', 80, 3], ['C', 70, 2], ['D', 60, 1], ['F', 0, 0]]])
  })
  it('who has no right to exams is refused; the papers of another exam are not made up', async () => {
    const id = await exam()
    for (const persona of ['counselor', 'accountant', 'parent', 'student']) for (const what of ['courses', 'scores']) expect((await world(persona)(`${A}/exams/${id}/${what}?schoolId=${S}`))?.status).toBe(403)
    const [published] = (await read('admin', `${A}/exams?schoolId=${S}&status=published`)).items
    for (const what of ['courses', 'scores']) expect(await world('admin')(`${A}/exams/${published.examId}/${what}?schoolId=${S}`)).toBeUndefined()
  })
})
