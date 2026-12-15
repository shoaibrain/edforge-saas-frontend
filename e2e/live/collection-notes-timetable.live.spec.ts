import { randomUUID } from 'node:crypto'
import type { APIRequestContext } from '@playwright/test'
import { api, expect, personaSchoolId, test } from './live'

type ExpectedPaper = {
  id: string
  startTime: string
  endTime: string
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label}: expected a non-empty string, received ${JSON.stringify(value)}`)
  }
  return value
}

function listItems(json: any, label = 'response'): any[] {
  if (Array.isArray(json)) return json
  if (Array.isArray(json?.items)) return json.items
  throw new Error(`${label}: expected an array or items array, received ${JSON.stringify(json)}`)
}

function reasonCodes(account: any): string[] {
  if (!Array.isArray(account?.followUp?.reasons)) return []
  return account.followUp.reasons
    .map((reason: any) => reason?.code)
    .filter((code: unknown): code is string => typeof code === 'string')
}

function collectionNoteId(json: any): string | undefined {
  const value =
    json?.id ??
    json?.note?.id ??
    json?.item?.id ??
    json?.collectionNote?.id ??
    json?.noteId ??
    json?.collectionNoteId ??
    json?.promiseId
  return typeof value === 'string' ? value : undefined
}

async function readCollectionNotes(request: APIRequestContext, base: string, studentId: string): Promise<any[]> {
  const res = await api(request, 'accountant', 'GET', `${base}?studentId=${studentId}&limit=20`)
  expect(res.status, JSON.stringify(res.json)).toBe(200)
  return listItems(res.json, 'collection notes')
}

async function readStudentAccounts(
  request: APIRequestContext,
  schoolId: string,
  limit: number,
): Promise<any[]> {
  const res = await api(
    request,
    'accountant',
    'GET',
    `/finance/schools/${schoolId}/student-accounts?sort=followUp&limit=${limit}`,
  )
  expect(res.status, JSON.stringify(res.json)).toBe(200)
  return listItems(res.json, 'student accounts')
}

async function choosePromiseStudent(request: APIRequestContext, schoolId: string): Promise<any | undefined> {
  const accounts = await readStudentAccounts(request, schoolId, 50)
  return accounts.find((account) => {
    const score = Number(account?.followUp?.score)
    return (
      typeof account?.studentId === 'string' &&
      Number.isFinite(score) &&
      score > 0 &&
      !reasonCodes(account).includes('PROMISE_PENDING')
    )
  })
}

function todayInKathmandu(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kathmandu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (type: string) => requiredString(parts.find((item) => item.type === type)?.value, type)
  return `${part('year')}-${part('month')}-${part('day')}`
}

function addUtcDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00.000Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

async function readTimetable(
  request: APIRequestContext,
  persona: 'admin' | 'teacher',
  schoolId: string,
  examId: string,
): Promise<any> {
  const res = await api(
    request,
    persona,
    'GET',
    `/academics/exams/${examId}?schoolId=${schoolId}&view=timetable`,
  )
  expect(res.status, `${persona} timetable: ${JSON.stringify(res.json)}`).toBe(200)
  return res.json
}

function timetableDays(timetable: any): any[] {
  if (!Array.isArray(timetable?.days)) {
    throw new Error(`Expected timetable days, received ${JSON.stringify(timetable)}`)
  }
  return timetable.days
}

function timetablePaperId(paper: any): unknown {
  return paper?.examCourseId ?? paper?.id
}

function papersOn(timetable: any, sittingDate: string): any[] {
  const day = timetableDays(timetable).find(
    (candidate) => String(candidate?.sittingDate ?? candidate?.date ?? '').slice(0, 10) === sittingDate,
  )
  expect(day, `timetable contains ${sittingDate}: ${JSON.stringify(timetable.days)}`).toBeTruthy()
  expect(Array.isArray(day.papers), `papers on ${sittingDate}`).toBe(true)
  return day.papers
}

function assertInitialTimetable(timetable: any, sittingDate: string, expected: ExpectedPaper[]): void {
  expect(timetable.unscheduled, 'all papers are scheduled').toEqual([])
  expect(Array.isArray(timetable.gradesWithoutSitting), 'gradesWithoutSitting is an array').toBe(true)
  expect(timetable.gradesWithoutSitting).not.toContain('4')

  const papers = papersOn(timetable, sittingDate)
  const startTimes = papers.map((paper) => paper.startTime)
  expect(startTimes, 'papers are ordered by startTime').toEqual([...startTimes].sort())
  expect(startTimes).toEqual(expected.map((paper) => paper.startTime))

  for (const wanted of expected) {
    const paper = papers.find((candidate) => timetablePaperId(candidate) === wanted.id)
    expect(paper, `paper ${wanted.id} is on ${sittingDate}`).toBeTruthy()
    expect(paper.startTime).toBe(wanted.startTime)
    expect(paper.endTime).toBe(wanted.endTime)
  }
}

function assertPaperAt(
  timetable: any,
  sittingDate: string,
  examCourseId: string,
  startTime: string,
  endTime: string,
): void {
  const occurrences = timetableDays(timetable).flatMap((day) =>
    Array.isArray(day?.papers)
      ? day.papers.filter((paper: any) => timetablePaperId(paper) === examCourseId)
      : [],
  )
  expect(occurrences, `paper ${examCourseId} occurs on exactly one day`).toHaveLength(1)

  const paper = papersOn(timetable, sittingDate).find(
    (candidate) => timetablePaperId(candidate) === examCourseId,
  )
  expect(paper, `paper ${examCourseId} is on ${sittingDate}`).toBeTruthy()
  expect(paper.startTime).toBe(startTime)
  expect(paper.endTime).toBe(endTime)
}

test.describe('collection notes and promise to pay @wave-r4', () => {
  test.use({ persona: 'accountant' })

  test('collection notes - accountant - records a promise, reads it back pending, the follow-up score drops, then cancels it', async ({
    request,
  }) => {
    test.setTimeout(120_000)
    const schoolId = await personaSchoolId(request, 'accountant')
    const base = `/finance/schools/${schoolId}/collection-notes`
    const chosen = await choosePromiseStudent(request, schoolId)
    if (!chosen) {
      test.skip(true, 'No student with follow-up dues and without PROMISE_PENDING is available')
      return
    }

    const studentId = requiredString(chosen.studentId, 'studentId')
    const scoreBefore = Number(chosen.followUp.score)
    const reasonsBefore = reasonCodes(chosen)
    const promisedDate = addUtcDays(todayInKathmandu(), 7)
    let promiseId: string | undefined

    try {
      const created = await api(request, 'accountant', 'POST', base, {
        kind: 'promise',
        studentId,
        amount: 1000,
        promisedDate,
        text: 'e2e-live promise',
      })
      expect(created.status, JSON.stringify(created.json)).toBe(201)
      promiseId = collectionNoteId(created.json)
      const id = requiredString(promiseId, 'created promise id')

      const notes = await readCollectionNotes(request, base, studentId)
      const row = notes.find((note) => note?.id === id)
      expect(row, 'the new promise is returned by collection-notes').toBeTruthy()
      expect(row).toMatchObject({
        id,
        kind: 'promise',
        studentId,
        promiseState: 'pending',
        promisedDate,
        text: 'e2e-live promise',
      })
      expect(Number(row.amount)).toBe(1000)
      expect(typeof row.createdAt).toBe('string')
      expect(row).toHaveProperty('createdBy')

      let after: any
      await expect
        .poll(
          async () => {
            const accounts = await readStudentAccounts(request, schoolId, 100)
            after = accounts.find((account) => account?.studentId === studentId)
            return after === undefined || reasonCodes(after).includes('PROMISE_PENDING')
          },
          { timeout: 15_000 },
        )
        .toBe(true)

      if (after !== undefined) {
        expect(reasonCodes(after)).toContain('PROMISE_PENDING')
        const scoreAfter = Number(after?.followUp?.score)
        expect(Number.isFinite(scoreAfter), 'follow-up score remains numeric').toBe(true)
        expect(scoreAfter).toBeLessThanOrEqual(scoreBefore)
        if (!reasonsBefore.includes('PROMISE_BROKEN')) {
          expect(scoreAfter).toBeLessThan(scoreBefore)
        }
      }
    } finally {
      if (promiseId) {
        const id = promiseId
        const cancelled = await api(request, 'accountant', 'POST', base, {
          kind: 'promise_cancelled',
          studentId,
          promiseId: id,
        })
        expect(cancelled.status, JSON.stringify(cancelled.json)).toBe(201)

        await expect
          .poll(
            async () => {
              const notes = await readCollectionNotes(request, base, studentId)
              return notes.find((note) => note?.id === id)?.promiseState
            },
            { timeout: 15_000 },
          )
          .toBe('cancelled')

        await expect
          .poll(
            async () => {
              const accounts = await readStudentAccounts(request, schoolId, 100)
              const current = accounts.find((account) => account?.studentId === studentId)
              return current === undefined || !reasonCodes(current).includes('PROMISE_PENDING')
            },
            { timeout: 15_000 },
          )
          .toBe(true)
      }
    }
  })

  test('collection notes - accountant - notice is recorded', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const base = `/finance/schools/${schoolId}/collection-notes`
    const chosen = await choosePromiseStudent(request, schoolId)
    if (!chosen) {
      test.skip(true, 'No student with follow-up dues and without PROMISE_PENDING is available')
      return
    }
    const studentId = requiredString(chosen.studentId, 'studentId')

    const created = await api(request, 'accountant', 'POST', base, {
      kind: 'notice',
      studentId,
      channel: 'in_app',
      text: 'e2e-live reminder',
    })
    expect(created.status, JSON.stringify(created.json)).toBe(201)
    const id = requiredString(collectionNoteId(created.json), 'created notice id')

    const notes = await readCollectionNotes(request, base, studentId)
    const row = notes.find((note) => note?.id === id)
    expect(row, 'the immutable notice is readable').toBeTruthy()
    expect(row).toMatchObject({
      id,
      kind: 'notice',
      studentId,
      text: 'e2e-live reminder',
    })
    expect(typeof row.createdAt).toBe('string')
    expect(row).toHaveProperty('createdBy')
  })

  test('collection notes - accountant - invalid input is rejected with 400', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const base = `/finance/schools/${schoolId}/collection-notes`
    const accounts = await readStudentAccounts(request, schoolId, 50)
    const studentId = accounts.find((account) => typeof account?.studentId === 'string')?.studentId
    if (!studentId) {
      test.skip(true, 'No student account is available for validation requests')
      return
    }

    const today = todayInKathmandu()
    const validPromiseDate = addUtcDays(today, 7)
    const invalidCases: { label: string; body: Record<string, unknown> }[] = [
      {
        label: 'promise without amount',
        body: {
          kind: 'promise',
          studentId,
          promisedDate: validPromiseDate,
          text: 'e2e-live invalid promise',
        },
      },
      {
        label: 'notice without channel',
        body: { kind: 'notice', studentId, text: 'e2e-live invalid notice' },
      },
      {
        label: 'promisedDate in the past',
        body: {
          kind: 'promise',
          studentId,
          amount: 1000,
          promisedDate: addUtcDays(today, -1),
          text: 'e2e-live invalid past promise',
        },
      },
      {
        label: 'promisedDate beyond ninety days',
        body: {
          kind: 'promise',
          studentId,
          amount: 1000,
          promisedDate: addUtcDays(today, 200),
          text: 'e2e-live invalid distant promise',
        },
      },
      {
        label: 'negative amount',
        body: {
          kind: 'promise',
          studentId,
          amount: -5,
          promisedDate: validPromiseDate,
          text: 'e2e-live invalid negative promise',
        },
      },
    ]

    for (const invalid of invalidCases) {
      const res = await api(request, 'accountant', 'POST', base, invalid.body)
      expect(res.status, `${invalid.label}: ${JSON.stringify(res.json)}`).toBe(400)
    }
  })

  test('collection notes - parent student teacher - writes and reads are refused', async ({ request }) => {
    const schoolId = await personaSchoolId(request, 'accountant')
    const base = `/finance/schools/${schoolId}/collection-notes`
    const studentId = randomUUID()

    for (const persona of ['parent', 'student', 'teacher'] as const) {
      const posted = await api(request, persona, 'POST', base, {
        kind: 'notice',
        studentId,
        channel: 'in_app',
        text: 'e2e-live refused notice',
      })
      expect(posted.status, `${persona} POST: ${JSON.stringify(posted.json)}`).toBe(403)

      const read = await api(
        request,
        persona,
        'GET',
        `${base}?studentId=${studentId}&limit=20`,
      )
      expect(read.status, `${persona} GET: ${JSON.stringify(read.json)}`).toBe(403)
    }
  })
})

test.describe('exam timetable slots @wave-r4', () => {
  test.use({ persona: 'principal' })

  test('exam timetable - admin and teacher - slots are scheduled, moved, checked for overlap and validated', async ({
    request,
  }) => {
    test.setTimeout(180_000)
    const schoolId = await personaSchoolId(request, 'principal')

    const exams = await api(request, 'teacher', 'GET', `/academics/exams?schoolId=${schoolId}&limit=20`)
    expect(exams.status, JSON.stringify(exams.json)).toBe(200)
    const existing = listItems(exams.json, 'existing exams')[0]
    if (!existing) {
      test.skip(true, 'An existing exam is required to supply the academic year, term and dates')
      return
    }

    const academicYearId = requiredString(existing.academicYearId, 'academicYearId')
    const termId = requiredString(existing.termId, 'termId')
    const startDate = requiredString(existing.startDate, 'startDate')
    const endDate = requiredString(existing.endDate, 'endDate')
    expect(startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(startDate <= endDate).toBe(true)

    const sectionsResponse = await api(
      request,
      'teacher',
      'GET',
      `/academics/sections?schoolId=${schoolId}&isActive=true`,
    )
    expect(sectionsResponse.status, JSON.stringify(sectionsResponse.json)).toBe(200)
    const sections = listItems(sectionsResponse.json, 'teacher sections')

    const coursesResponse = await api(
      request,
      'admin',
      'GET',
      `/academics/courses?schoolId=${schoolId}&limit=50`,
    )
    expect(coursesResponse.status, JSON.stringify(coursesResponse.json)).toBe(200)
    const courses = listItems(coursesResponse.json, 'courses')
    const includesGradeFour = (course: any) =>
      Array.isArray(course?.gradeLevels) &&
      course.gradeLevels.some((grade: unknown) => String(grade) === '4')

    const mathematicsSections = sections.filter(
      (section) => section?.courseName === 'Mathematics' && typeof section?.courseId === 'string',
    )
    const mathematics =
      mathematicsSections.find((section) => String(section?.gradeLevel ?? section?.grade ?? '') === '4') ??
      mathematicsSections.find((section) =>
        includesGradeFour(courses.find((course) => course?.courseId === section.courseId)),
      ) ??
      mathematicsSections[0]

    if (!mathematics) {
      test.skip(true, 'The teacher has no active Mathematics section')
      return
    }

    const firstCourseId = requiredString(mathematics.courseId, 'Mathematics courseId')
    const secondCourse = courses.find(
      (course) => course?.courseId !== firstCourseId && includesGradeFour(course),
    )
    const secondCourseId = secondCourse
      ? requiredString(secondCourse.courseId, 'second courseId')
      : undefined

    const firstDateCandidate = addUtcDays(startDate, 1)
    const secondDateCandidate = addUtcDays(startDate, 2)
    const firstSittingDate = firstDateCandidate <= endDate ? firstDateCandidate : startDate
    const secondSittingDate = secondDateCandidate <= endDate ? secondDateCandidate : firstSittingDate

    let examId: string | undefined

    try {
      const createdExam = await api(request, 'admin', 'POST', '/academics/exams', {
        schoolId,
        examName: `e2e-live timetable ${Date.now()}`,
        academicYearId,
        termId,
        startDate,
        endDate,
        examType: 'unit_test',
        gradeLevels: ['4'],
      })
      expect(createdExam.status, JSON.stringify(createdExam.json)).toBe(201)
      examId = typeof createdExam.json?.examId === 'string' ? createdExam.json.examId : undefined
      const id = requiredString(examId, 'created examId')

      const firstPaperResponse = await api(request, 'admin', 'POST', `/academics/exams/${id}/courses`, {
        schoolId,
        courseId: firstCourseId,
        maxMarks: 50,
        sittingDate: firstSittingDate,
        startTime: '09:00',
        endTime: '11:00',
      })
      expect(firstPaperResponse.status, JSON.stringify(firstPaperResponse.json)).toBe(201)
      const firstPaperId = requiredString(firstPaperResponse.json?.examCourseId, 'first examCourseId')

      let secondPaperId: string | undefined
      if (secondCourseId) {
        const secondPaperResponse = await api(request, 'admin', 'POST', `/academics/exams/${id}/courses`, {
          schoolId,
          courseId: secondCourseId,
          maxMarks: 50,
          sittingDate: firstSittingDate,
          startTime: '13:00',
          endTime: '14:30',
        })
        expect(secondPaperResponse.status, JSON.stringify(secondPaperResponse.json)).toBe(201)
        secondPaperId = requiredString(secondPaperResponse.json?.examCourseId, 'second examCourseId')
      }

      const expectedPapers: ExpectedPaper[] = [
        { id: firstPaperId, startTime: '09:00', endTime: '11:00' },
      ]
      if (secondPaperId) {
        expectedPapers.push({ id: secondPaperId, startTime: '13:00', endTime: '14:30' })
      }

      for (const persona of ['admin', 'teacher'] as const) {
        const timetable = await readTimetable(request, persona, schoolId, id)
        assertInitialTimetable(timetable, firstSittingDate, expectedPapers)
      }

      const moved = await api(
        request,
        'admin',
        'PATCH',
        `/academics/exams/${id}/courses/${firstPaperId}`,
        { schoolId, sittingDate: secondSittingDate },
      )
      expect(moved.status, `move paper: ${JSON.stringify(moved.json)}`).toBe(200)

      const movedTimetable = await readTimetable(request, 'admin', schoolId, id)
      assertPaperAt(movedTimetable, secondSittingDate, firstPaperId, '09:00', '11:00')
      if (secondPaperId && secondSittingDate !== firstSittingDate) {
        assertPaperAt(movedTimetable, firstSittingDate, secondPaperId, '13:00', '14:30')
      }

      if (secondPaperId) {
        const overlapped = await api(
          request,
          'admin',
          'PATCH',
          `/academics/exams/${id}/courses/${secondPaperId}`,
          {
            schoolId,
            sittingDate: secondSittingDate,
            startTime: '10:00',
            endTime: '12:00',
          },
        )
        expect(overlapped.status, `overlap paper: ${JSON.stringify(overlapped.json)}`).toBe(200)

        const overlapTimetable = await readTimetable(request, 'admin', schoolId, id)
        assertPaperAt(overlapTimetable, secondSittingDate, secondPaperId, '10:00', '12:00')
        const advice = [
          ...(Array.isArray(overlapTimetable?.advice) ? overlapTimetable.advice : []),
          ...timetableDays(overlapTimetable).flatMap((day) =>
            Array.isArray(day?.advice) ? day.advice : [],
          ),
        ]
        const adviceCodes = advice.map((entry) => (typeof entry === 'string' ? entry : entry?.code))
        expect(adviceCodes).toContain('PAPER_OVERLAP')
      }

      const reversedTimes = await api(
        request,
        'admin',
        'PATCH',
        `/academics/exams/${id}/courses/${firstPaperId}`,
        { schoolId, startTime: '11:00', endTime: '09:00' },
      )
      expect(reversedTimes.status, `reversed times: ${JSON.stringify(reversedTimes.json)}`).toBe(400)

      const afterInvalidPatches = await readTimetable(request, 'admin', schoolId, id)
      assertPaperAt(afterInvalidPatches, secondSittingDate, firstPaperId, '09:00', '11:00')
    } finally {
      if (examId) {
        const id = examId
        const deleted = await api(
          request,
          'admin',
          'DELETE',
          `/academics/exams/${id}?schoolId=${schoolId}`,
        )
        expect(deleted.status, JSON.stringify(deleted.json)).toBe(204)

        const gone = await api(
          request,
          'admin',
          'GET',
          `/academics/exams/${id}?schoolId=${schoolId}&view=timetable`,
        )
        expect(gone.status, JSON.stringify(gone.json)).toBe(404)
      }
    }
  })
})
