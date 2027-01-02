import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Alder Ridge School, Wednesday February 10 2027 at 10:48 AM.
const reads: Record<string, { state: string; data?: unknown } | undefined> & Record<'classes', { state: string; data?: unknown }> = {} as never
vi.mock('@edforge/api-client/hooks', () => ({
  useSchoolTimetable: () => reads.timetable,
  useSectionsSummary: () => reads.classes,
  useSchoolDay: () => reads.register,
  useStaffAttendance: () => reads.marks,
  useLeaveForToday: () => ({ away: reads.away, waiting: reads.waiting }),
  useApprovalsInbox: () => reads.inbox ?? { state: 'off' },
  useRangeEvents: () => reads.events?.data ? { ...reads.events, byDate: new Map([['2027-02-10', reads.events.data.items]]) } : reads.events ?? { state: 'off', byDate: new Map() },
  useStaffList: () => ({ state: 'ready', rows: [], hasMore: false, moreFailed: false }),
  useBusAideGaps: () => (switches.has('acadBusAideGaps') ? [{ routeId: 'r3', busLabel: 'Bus 3', provider: 'Pine Valley Coaches', coveredThisMorningBy: 'Nathan Lawson' }] : []),
  useNoticesNotRead: () => (switches.has('acadNoticeReaders') ? new Map([['n1', 3]]) : new Map()),
}))
const switches = new Set<string>()
vi.mock('@edforge/api-client/features', () => ({ useFeature: (key: string) => switches.has(key) }))
vi.mock('../../../../hooks/useClassPeriods', () => ({ useClassPeriods: () => reads.bell }))

import { quietWords } from '../model/words'
import { useLeaderDay } from '../useLeaderDay'

const P1 = { classPeriodId: 'p1', periodName: 'Period 1', startTime: '09:30', endTime: '10:15' }
const P2 = { classPeriodId: 'p2', periodName: 'Period 2', startTime: '10:30', endTime: '11:15' }
const meet = (p: typeof P1, sectionId: string, sectionName: string) => ({ ...p, sectionId, sectionName, courseName: 'English', room: 'Room 101', staff: [], cover: null })

beforeEach(() => {
  reads.register = { state: 'ready', data: {} }
  reads.timetable = { state: 'ready', data: { isSchoolDay: true, periods: [meet(P1, '9b', 'Grade 9 B'), meet(P1, '7a', 'Grade 7 A'), meet(P2, '9b', 'Grade 9 B')] } }
  reads.bell = { isLoading: false, data: { items: [
    { periodId: 'p1', classPeriodName: 'Period 1', startTime: '09:30', endTime: '10:15', periodType: 'instructional' },
    { periodId: 'p2', classPeriodName: 'Period 2', startTime: '10:30', endTime: '11:15', periodType: 'instructional' },
  ] } } as never
  reads.classes = { state: 'ready', data: { items: [
    { sectionId: '9b', sectionName: 'Grade 9 B', primaryTeacherName: 'Richard Brennan', studentCount: 18, attendance: { state: 'not_started' } },
    { sectionId: '7a', sectionName: 'Grade 7 A', primaryTeacherName: 'Bella Rivera', studentCount: 20, attendance: { state: 'not_started' } },
    // One class has taken attendance, so the morning isn't an unmarked one.
    { sectionId: '6a', sectionName: 'Grade 6 A', primaryTeacherName: 'Paige Lawson', studentCount: 17, attendance: { state: 'complete' } },
  ] } }
  reads.marks = { state: 'ready', data: { enabled: true, days: [] } }
  reads.away = { state: 'ready', data: { items: [] } }
  reads.waiting = { state: 'ready', data: { items: [] } }
  reads.inbox = undefined
  switches.clear()
})

describe('useLeaderDay', () => {
  const ask = (approve: boolean) => ({ studentLeave: { studentId: 'x' }, ...(approve ? { approve: { method: 'PATCH', path: '/x' } } : {}) })
  const end = (decidesLeave = true) => renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { decidesLeave })).result.current.rows.at(-1)

  it('leaves it off a day that does not decide it there, without calling dismissal quiet', () => {
    switches.add('acadStudentLeave')
    reads.inbox = { state: 'ready', data: { items: [ask(true)] } }
    const row = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { studentLeaveHere: false })).result.current.rows.at(-1)
    expect(row?.items.some((i) => i.asks)).toBe(false)
    expect(row?.quiet).not.toBe(quietWords.dismissal)
  })

  it('puts the student leave this person may decide at dismissal, and opens the panel', () => {
    switches.add('acadStudentLeave')
    reads.inbox = { state: 'ready', data: { items: [ask(true), ask(true), ask(false)] } }
    // A vice principal decides no staff leave and may still decide a student's.
    const row = end(false)
    expect(row?.items.map((i) => [i.title, i.action?.to, i.asks])).toEqual([['2 student leave requests', 'approvals', true]])
  })

  it('never calls dismissal quiet while the student requests are unread', () => {
    switches.add('acadStudentLeave')
    reads.inbox = { state: 'ready', data: { items: [], unavailable: ['student_leave'] } as never }
    expect(end()?.quiet).toBeUndefined()
    reads.inbox = { state: 'ready', data: { items: [] } }
    expect(end()?.quiet).toBe('Nothing is waiting for you before dismissal.')
  })

  it('hangs the not-marked classes on Period 1 and counts the classes in session', () => {
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48'))
    expect(result.current.state).toBe('ready')
    const p1 = result.current.rows.find((r) => r.name === 'Period 1')
    expect(p1?.items.map((i) => i.title)).toEqual(['Grade 9 B and Grade 7 A didn’t take attendance'])
    expect(result.current.inSession).toBe(1)
  })

  it('says once that no class took attendance when nothing is marked anywhere', () => {
    reads.classes = { state: 'ready', data: { items: (reads.classes.data as { items: { sectionId: string }[] }).items.filter((c) => c.sectionId !== '6a') } }
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48'))
    expect(result.current.rows.find((r) => r.name === 'Period 1')?.items.map((i) => i.title)).toEqual(['No class took attendance'])
  })

  it('counts no classes in session when there is no clock to go by', () => {
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { timeless: true }))
    expect(result.current.state).toBe('ready')
    expect(result.current.inSession).toBeUndefined()
  })

  it('leaves out a subject class the overview says takes no attendance (a school that marks once a day)', () => {
    reads.classes = { state: 'ready', data: { items: [
      ...(reads.classes.data as { items: unknown[] }).items,
      { sectionId: '8b-math', sectionName: 'Grade 8 B', primaryTeacherName: 'Claire Greene', studentCount: 17, attendance: { state: 'not_started' } },
    ] } }
    reads.timetable = { state: 'ready', data: { isSchoolDay: true, periods: [meet(P1, '9b', 'Grade 9 B'), meet(P1, '7a', 'Grade 7 A'), meet(P1, '8b-math', 'Grade 8 B')] } }
    reads.register = { state: 'ready', data: { sectionCompletion: { sections: [{ sectionId: '9b', expected: true }, { sectionId: '7a', expected: true }, { sectionId: '8b-math', expected: false, keepsDailyRegister: false }] } } }
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { yearId: 'y' }))
    expect(result.current.rows.find((r) => r.name === 'Period 1')?.items.map((i) => i.title)).toEqual(['Grade 9 B and Grade 7 A didn’t take attendance'])
  })

  it('says what each quiet row found, only from the reads behind it (2.0.2 Today, empty)', () => {
    reads.classes = { state: 'ready', data: { items: (reads.classes.data as { items: object[] }).items.map((c) => ({ ...c, attendance: { state: 'complete' } })) } }
    const quiet = () => renderHook(() => useLeaderDay('s', '2027-02-10', '10:48')).result.current.rows.map((r) => [r.name, r.quiet])
    expect(quiet()).toEqual([['Period 1', 'Every Period 1 class has taken attendance.'], ['Period 2', undefined], ['Dismissal', 'Nothing is waiting for you before dismissal.']])
    reads.waiting = { state: 'failed' }
    expect(quiet().at(-1)).toEqual(['Dismissal', undefined])
  })

  it('hangs no leave decision, and claims nothing about one, for who doesn’t decide leave (R-9)', () => {
    reads.waiting = { state: 'ready', data: { items: [{ leaveId: 'l1', staffId: 's1', staffName: 'Claire Greene', leaveType: 'personal', status: 'pending', startDate: '2027-02-12', endDate: '2027-02-12', createdAt: '2027-02-08T00:00:00Z' }] } }
    const keys = (decidesLeave: boolean) => renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { decidesLeave })).result.current.rows.flatMap((r) => [r.quiet, ...r.items.map((i) => i.key)])
    expect(keys(true)).toContain('leave-waiting')
    expect(keys(false)).not.toContain('leave-waiting')
    expect(keys(false)).not.toContain('Nothing is waiting for you before dismissal.')
  })

  it('says the day failed, never that nothing needs you, when the timetable can’t be read', () => {
    reads.timetable = { state: 'failed' }
    expect(renderHook(() => useLeaderDay('s', '2027-02-10', '10:48')).result.current).toMatchObject({ state: 'failed', rows: [] })
  })

  it.each(['failed', 'loading', 'refused'])('names no class while the overview, which says who takes attendance, is %s', (state) => {
    reads.register = { state }
    const day = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { yearId: 'y' })).result.current
    expect(day.rows.flatMap((r) => r.items)).toEqual([])
    expect(day.rows.map((r) => r.quiet ?? '').join()).not.toMatch(/attendance\.|has been taken/)
    expect(!!day.attendanceFailed).toBe(state === 'failed')
  })

  it('leaves the attendance items off when the class read fails, and keeps the day', () => {
    reads.classes = { state: 'failed' }
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48'))
    expect(result.current.state).toBe('ready')
    expect(result.current.rows.flatMap((r) => r.items)).toEqual([])
  })

  it('says a meeting’s agenda and the parents who haven’t seen a notice only with their switches on', () => {
    reads.bell = { isLoading: false, data: { items: [
      { periodId: 'p7', classPeriodName: 'Period 7', startTime: '14:30', endTime: '15:15', periodType: 'instructional' },
      { periodId: 'p8', classPeriodName: 'Period 8', startTime: '15:15', endTime: '16:00', periodType: 'instructional' },
    ] } } as never
    reads.events = { state: 'ready', data: { items: [
      { eventKey: 'trip', eventType: 'school_program', description: 'Grade 4 back from the science museum', startTime: '14:45', endTime: '15:00', audience: 'all', location: 'Gate 2', expectedHeadcount: 32, noticeId: 'n1' },
      { eventKey: 'meet', eventType: 'other', description: 'Staff meeting', startTime: '15:30', endTime: '16:10', audience: 'faculty', location: 'Staff room', expectedHeadcount: 48, agenda: 'exams and cover' },
    ] } }
    const subs = () => renderHook(() => useLeaderDay('s', '2027-02-10', '10:48')).result.current.rows.flatMap((r) => r.items).filter((i) => i.key.startsWith('event-')).map((i) => i.sub)
    expect(subs()).toEqual(['Gate 2 · 32 children', 'Staff room · 48 staff'])
    switches.add('acadEventAgenda').add('acadNoticeReaders')
    expect(subs()).toEqual(['Gate 2 · 32 children · parents told in the app, 3 haven’t seen it', 'Staff room · 48 staff · exams and cover'])
    switches.clear()
    reads.events = undefined
  })
})

describe('a bus with no aide (edforge #2403)', () => {
  const lines = () => {
    const { result } = renderHook(() => useLeaderDay('s', '2027-02-10', '10:48'))
    return JSON.stringify(result.current)
  }
  it('says it at home time only with the switch on', () => {
    expect(lines()).not.toContain('bus aide')
    switches.add('acadBusAideGaps')
    expect(lines()).toContain('Bus 3 has no bus aide this afternoon')
    expect(lines()).toContain('Its aide from Pine Valley Coaches is off today · Nathan Lawson rode it this morning')
    switches.delete('acadBusAideGaps')
  })
})

describe('what the day says about teachers and unread parts', () => {
  const teacher = [{ staffId: 't1', role: 'primary', name: 'June Park' }]
  const P3 = { classPeriodId: 'p3', periodName: 'Period 3', startTime: '11:30', endTime: '12:15' }
  const P4 = { classPeriodId: 'p4', periodName: 'Period 4', startTime: '12:30', endTime: '13:15' }
  const P5 = { classPeriodId: 'p5', periodName: 'Period 5', startTime: '13:30', endTime: '14:15' }
  const all = [P1, P2, P3, P4, P5]
  beforeEach(() => {
    reads.timetable = { state: 'ready', data: { isSchoolDay: true, periods: all.flatMap((p) => ['9b', '7a'].map((id) => ({ ...meet(p, id, id), staff: teacher }))) } }
    reads.bell = { isLoading: false, data: { items: all.map((p) => ({ periodId: p.classPeriodId, classPeriodName: p.periodName, startTime: p.startTime, endTime: p.endTime, periodType: 'instructional' })) } } as never
  })
  const mark = (status: string, staffId = 't1') => { reads.marks = { state: 'ready', data: { enabled: true, days: [{ date: '2027-02-10', entries: [{ staffId, status }] }] } } }
  const day = () => renderHook(() => useLeaderDay('s', '2027-02-10', '10:48')).result.current
  const lines = () => day().rows.map((r) => r.quiet).join(' | ')
  const warnings = () => day().rows.flatMap((r) => r.items).filter((i) => i.key.startsWith('no-teacher')).map((i) => i.sub)

  it('says every class has its teacher only where each one is marked in', () => {
    mark('present')
    expect(lines()).toContain('All 2 classes have their teacher.')
    expect(lines()).toContain('every class has its teacher')
    mark('present', 'someone-else')
    expect(lines()).not.toContain('their teacher')
    expect(lines()).not.toContain('its teacher')
  })

  it('says a teacher marked absent with no substitute, once, and claims nothing', () => {
    mark('absent')
    expect(warnings()).toEqual(['June Park is marked absent · Room 101 · 18 children waiting'])
    expect(lines()).not.toContain('teacher')
  })

  it('says a teacher on approved leave is away even with a morning mark missing', () => {
    mark('present', 'someone-else')
    reads.away = { state: 'ready', data: { items: [{ staffId: 't1', status: 'approved' }] } }
    expect(warnings()[0]).toBe('June Park is on leave · Room 101 · 18 children waiting')
    expect(lines()).not.toContain('teacher')
  })

  it('claims nothing and names the part when the staff leave can’t be read', () => {
    mark('present')
    reads.away = { state: 'failed' }
    expect(day().unread).toEqual(['staff leave'])
    expect(lines()).not.toContain('teacher')
  })

  it('names a refused read, not one this person never asked for', () => {
    reads.marks = { state: 'refused' }
    expect(day().unread).toEqual([])
    reads.marks = { state: 'refused', error: new Error('403') } as never
    expect(day().unread).toEqual(['staff attendance'])
  })

  it('never says every class took attendance while one with no teacher hasn’t', () => {
    const items = (reads.classes.data as { items: object[] }).items
    reads.classes = { state: 'ready', data: { items: [{ ...items[0], attendance: { state: 'complete' } }, { ...items[1], primaryTeacherName: undefined }] } }
    expect(lines()).not.toMatch(/attendance\.|has been taken/)
  })

  it('warns of an absent teacher’s class that has no room', () => {
    reads.timetable = { state: 'ready', data: { isSchoolDay: true, periods: [{ ...meet(P2, '9b', '9b'), room: null, staff: teacher }] } }
    mark('absent')
    expect(warnings()).toEqual(['June Park is marked absent · 18 children waiting'])
  })
  it('speaks for the registers, not for every class, where one in the period keeps none', () => {
    const line = () => renderHook(() => useLeaderDay('s', '2027-02-10', '10:48', { yearId: 'y' })).result.current.rows.find((r) => r.name === 'Period 1')?.quiet
    const items = (reads.classes.data as { items: object[] }).items
    reads.classes = { state: 'ready', data: { items: items.map((c) => ({ ...c, attendance: { state: 'complete' } })) } }
    reads.register = { state: 'ready', data: { sectionCompletion: { sections: [{ sectionId: '7a', expected: false }] } } }
    expect(line()).toBe('Every register due in Period 1 has been taken.')
  })

})
