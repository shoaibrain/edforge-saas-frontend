/**
 * The exam papers and score sheets the sample school serves, held to the server's schemas and to the
 * figures the approved exam pages draw.
 */
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { examCourseListResponseSchema, examScoreListResponseSchema, scoreChangeRequestListResponseSchema, scoreSheetListResponseSchema } from '@aibrains/shared-types'
import { SAMPLE, staffNamed } from '../fixtures/sample-school'
import { sectionById } from '../fixtures/sample-school/day'
import { UNIT_TEST, WINTER_EXAM } from '../fixtures/sample-school/exam-sheets'
import { sampleSchoolHandlers } from './sample-school'

const S = SAMPLE.school.id
const A = '/api/academics'
const read = (persona: string, path: string) => getResponse(sampleSchoolHandlers({ persona }), new Request(`http://localhost${path}`), { baseUrl: 'http://localhost' })
const json = async (persona: string, path: string) => (await read(persona, path))!.json()
const sheets = async (persona: string) => scoreSheetListResponseSchema.parse(await json(persona, `${A}/exams/${UNIT_TEST.examId}/score-sheets?schoolId=${S}`)).items
/** A class's paper counts once, whatever its parts. */
const papersIn = (items: Awaited<ReturnType<typeof sheets>>) => new Map(items.map((s) => [`${s.examCourseId}#${s.sectionId}`, s.state]))

describe('exam papers', () => {
  it('the winter term exams have their 31 papers, one subject a day', async () => {
    const { items } = examCourseListResponseSchema.parse(await json('admin', `${A}/exams/${WINTER_EXAM.examId}/courses?schoolId=${S}`))
    expect(items).toHaveLength(31)
    expect(new Set(items.map((p) => `${p.sittingDate} ${p.courseName}`)).size).toBe(5)
    expect(new Set(items.map((p) => p.examCourseId)).size).toBe(31)
  })

  it('Unit test 2 has 54 papers: 43 checked, 4 to check and 7 being scored', async () => {
    const states = [...papersIn(await sheets('vice-principal')).values()]
    expect([states.length, ...['checked', 'submitted', 'entering'].map((k) => states.filter((s) => s === k).length)]).toEqual([54, 43, 4, 7])
  })

  it('every sheet is on a paper of the exam', async () => {
    const { items } = examCourseListResponseSchema.parse(await json('admin', `${A}/exams/${UNIT_TEST.examId}/courses?schoolId=${S}`))
    expect(items).toHaveLength(18)
    const held = new Set(items.map((p) => p.examCourseId))
    expect((await sheets('admin')).filter((s) => !held.has(s.examCourseId))).toEqual([])
  })

  it('Claire Greene teaches five of them: one to score, one sent, three checked', async () => {
    const claire = staffNamed('Claire Greene').id
    const mine = (await sheets('teacher')).filter((s) => sectionById(s.sectionId)?.dto.primaryTeacherId === claire)
    expect([...papersIn(mine).values()].sort()).toEqual(['checked', 'checked', 'checked', 'entering', 'submitted'])
    expect(mine.find((s) => s.state === 'entering')!.allowed).toContain('edit')
  })

  it('the one asked change and the scores of Science 8 A read as the server writes them', async () => {
    const { items } = scoreChangeRequestListResponseSchema.parse(await json('vice-principal', `${A}/exams/${UNIT_TEST.examId}/score-change-requests?schoolId=${S}&status=pending`))
    expect(items.map((r) => [r.current?.rawScore, r.proposed.rawScore])).toEqual([[41, 46]])
    const { items: scores } = examScoreListResponseSchema.parse(await json('vice-principal', `${A}/exams/${UNIT_TEST.examId}/scores?schoolId=${S}&limit=250`))
    expect(scores.filter((s) => s.componentScores?.theory === 7).length).toBeGreaterThan(0)
  })
})
