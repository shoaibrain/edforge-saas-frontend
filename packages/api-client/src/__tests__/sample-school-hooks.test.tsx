/**
 * The hooks against the US sample school the design draws: the same request the
 * page sends, answered by the shared handlers, gives the figures on the page.
 */
import { createElement, type ReactNode } from 'react'
import { http, HttpResponse } from 'msw'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import { featureSwitchesKey } from '../features'
import * as hooks from '../hooks'
import { SAMPLE, staffDto, studentsOf } from '../../../../test-utils/fixtures/sample-school'
import { sampleSchoolHandlers } from '../../../../test-utils/mocks/sample-school'
import { server } from '../../../../test-utils/mocks/server'

const { counts, attendanceToday: day, now } = SAMPLE
const S = SAMPLE.school.id
const Y = SAMPLE.year.id
const known = hooks.known

function mount<T>(use: () => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(featureSwitchesKey(), { acadResidential: true, acadTransport: true })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return renderHook(use, { wrapper }).result
}

beforeEach(() => {
  server.use(...sampleSchoolHandlers())
})

describe('the counts on Today', () => {
  it('students in the school', async () => {
    const students = mount(() => hooks.useStudentsEnrolled(S, Y))
    await waitFor(() => expect(students.current).toEqual(known(counts.students)))
  })

  it('attendance: late is in, and a student not marked is neither in nor absent', async () => {
    const recorded = day.in + day.late + day.absent
    const sections = SAMPLE.classes.map((c, i) => ({ studentCount: c.size, recordedCount: i < day.notMarked ? c.size - 1 : c.size, keepsDailyRegister: true }))
    server.use(http.get('/api/academics/attendance/overview', ({ request }) => {
      expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({ schoolId: S, academicYearId: Y, date: now.date })
      return HttpResponse.json({ todaySummary: { totalRecorded: recorded, present: day.in + day.late, late: day.late, absent: day.absent, excused: 0 }, sectionCompletion: { sections } })
    }))
    const today = mount(() => hooks.useAttendanceToday(S, Y, now.date))
    await waitFor(() => expect(today.current).toEqual({
      in: known(counts.inToday), late: known(day.late), absent: known(counts.absent), notMarked: known(counts.notMarked), classes: known(counts.classes),
    }))
    expect(counts.inToday + counts.absent + counts.notMarked).toBe(counts.students)
  })

  it('boarders and riders', async () => {
    const half = counts.riders / 2
    server.use(
      http.get(`/api/academics/schools/${S}/residences`, () => HttpResponse.json([{ isActive: true, occupied: counts.boarders }])),
      http.get('/api/academics/transport/routes', () => HttpResponse.json({ items: [{ isActive: true, riderCount: half }, { isActive: true, riderCount: half }] })),
    )
    const both = mount(() => ({ boarders: hooks.useBoarders(S), riders: hooks.useRiders(S) }))
    await waitFor(() => expect(both.current).toEqual({ boarders: known(counts.boarders), riders: known(counts.riders) }))
  })
})

describe('the lists', () => {
  it('students come a page at a time and end at the same count Today shows', async () => {
    const list = mount(() => hooks.useStudentList(S, { sort: 'name', limit: 200 }))
    await waitFor(() => expect(list.current.state).toBe('ready'))
    expect(list.current.total).toBe(counts.students)
    while (list.current.hasMore) {
      const read = list.current.rows.length
      act(() => list.current.loadMore())
      await waitFor(() => expect(list.current.rows.length).toBeGreaterThan(read))
    }
    expect(new Set(list.current.rows.map((row) => row.studentId)).size).toBe(counts.students)
  })

  it('a search and a class narrow it on the server', async () => {
    const eighth = SAMPLE.classes.find((c) => c.gradeLevel === '8') as (typeof SAMPLE.classes)[number]
    const list = mount(() => ({ found: hooks.useStudentList(S, { search: 'Ethan Carter' }), inClass: hooks.useStudentList(S, { sectionId: eighth.id }) }))
    await waitFor(() => expect([list.current.found.state, list.current.inClass.state]).toEqual(['ready', 'ready']))
    expect(list.current.found.rows.map((row) => row.fullName)).toEqual(['Ethan Carter'])
    expect(list.current.inClass.rows.map((row) => row.studentId).sort()).toEqual(studentsOf(eighth).map((s) => s.id).sort())
  })

  it('classes and staff match their counts', async () => {
    const lists = mount(() => ({ classes: hooks.useSectionList(S), staff: hooks.useStaffList(S) }))
    await waitFor(() => expect([lists.current.classes.rows.length, lists.current.staff.rows.length]).toEqual([counts.classes, counts.staff]))
  })
})

describe('one record', () => {
  it('a student, a class with its students, and a staff member', async () => {
    const [student] = SAMPLE.students
    const [person] = SAMPLE.staff
    const [first] = SAMPLE.classes
    if (!student || !person || !first) throw new Error('The sample school is empty')
    const read = mount(() => ({ student: hooks.useStudentRecord(S, student.id), section: hooks.useSectionRecord(S, first.id), roster: hooks.useSectionRoster(S, first.id), staff: hooks.useStaffRecord(person.id) }))
    await waitFor(() => expect(Object.values(read.current).map((r) => r.state)).toEqual(['ready', 'ready', 'ready', 'ready']))
    expect(read.current.student.data).toMatchObject({ studentId: student.id, firstName: student.firstName })
    expect(read.current.section.data).toMatchObject({ sectionName: first.name, currentEnrollment: first.size })
    expect(read.current.roster.data?.items).toHaveLength(first.size)
    expect(read.current.staff.data).toEqual(staffDto(person))
  })

  it('a student who is not in the school is missing, not a failure', async () => {
    const gone = mount(() => hooks.useStudentRecord(S, '00000000-0000-4000-8000-000000000000'))
    await waitFor(() => expect(gone.current.state).toBe('missing'))
  })
})
