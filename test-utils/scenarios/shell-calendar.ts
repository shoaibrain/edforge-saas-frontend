/**
 * MSW scenario for the Calendar review screens, keyed `<screen id>:<state>`
 * (scripts/design-parity/manifests/manifest.shell.json).
 *
 * The week the design draws: Sunday 27 Mangsir to Saturday 4 Poush 2083
 * (13 to 19 December 2026), today Wednesday 1 Poush at 10:48 AM. It serves
 * what the calendar's reads carry (apps/shell/src/lib/calendar/v1.ts): the
 * school's bell (class periods), the ledger with its calendar blocks, the
 * fee due date and the staff leave days, and a teacher's own periods. None of
 * those reads has a time of day or a leave awaiting a decision, so the timed
 * items and "Waiting for you" in the design have nothing to draw from here.
 * The Day wall adds the whole-school day: 26 classes, eight periods, with the
 * design's exceptions (no teacher, attendance not marked, a substitute).
 */

import { http, HttpResponse, type RequestHandler } from 'msw'
import { REVIEW_IDS } from '../fixtures/review-school'

/** Wednesday 1 Poush 2083, 10:48 AM in Kathmandu. */
export const SHELL_CALENDAR_NOW = '2026-12-16T05:03:00.000Z'

const { schoolId, tenantId, academicYearId } = REVIEW_IDS
const STAMP = '2026-04-14T00:00:00.000Z'
const WEEK_FIRST = '2026-12-13'
const API = '/api'

const BELL: readonly [string, string, string, 'instructional' | 'lunch'][] = [
  ['Period 1', '09:30', '10:15', 'instructional'],
  ['Period 2', '10:15', '11:00', 'instructional'],
  ['Period 3', '11:00', '11:45', 'instructional'],
  ['Break', '11:45', '12:15', 'lunch'],
  ['Period 4', '12:15', '13:00', 'instructional'],
  ['Period 5', '13:00', '13:45', 'instructional'],
  ['Period 6', '13:45', '14:30', 'instructional'],
  ['Period 7', '14:30', '15:15', 'instructional'],
  ['Period 8', '15:15', '16:00', 'instructional'],
]

const classPeriods = () => ({
  items: BELL.map(([classPeriodName, startTime, endTime, periodType], i) => ({
    periodId: `00000004-0000-4000-8000-0000000000${String(i + 1).padStart(2, '0')}`,
    tenantId,
    schoolId,
    classPeriodName,
    startTime,
    endTime,
    durationMinutes: periodType === 'lunch' ? 30 : 45,
    sortOrder: i + 1,
    periodType,
    isAcademic: periodType === 'instructional',
    createdAt: STAMP,
    updatedAt: STAMP,
  })),
  hasMore: false,
})

const BLOCKS = [
  { blockId: 'b-library', blockName: 'Library week opens', blockDescriptor: 'other', childEventType: 'school_program', startDate: '2026-12-14', endDate: '2026-12-14' },
  { blockId: 'b-science', blockName: 'Science fair set-up', blockDescriptor: 'other', childEventType: 'school_program', startDate: '2026-12-17', endDate: '2026-12-17' },
  { blockId: 'b-exams', blockName: 'Exams begin', blockDescriptor: 'exam_block', childEventType: 'exam_window', startDate: '2026-12-18', endDate: '2026-12-18' },
]

const FEES = [{ date: '2026-12-16', name: 'Poush fees go out', feeStructureId: 'fee-poush', feeType: 'tuition', frequency: 'monthly' }]

const LEAVE = [
  { date: '2026-12-16', count: 1, staff: [{ staffId: 'staff-sunita', staffName: 'Sunita Rai' }] },
  { date: '2026-12-17', count: 2, staff: [{ staffId: 'staff-sunita', staffName: 'Sunita Rai' }, { staffId: 'staff-kishor', staffName: 'Kishor KC' }] },
  { date: '2026-12-18', count: 1, staff: [{ staffId: 'staff-kishor', staffName: 'Kishor KC' }] },
]

const addDays = (iso: string, by: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10)
const within = (from: string, to: string, start: string, end: string) => start <= to && end >= from

function ledger(url: URL) {
  const from = url.searchParams.get('from') ?? WEEK_FIRST
  const to = url.searchParams.get('to') ?? addDays(WEEK_FIRST, 6)
  const include = (url.searchParams.get('include') ?? '').split(',')
  const days: { date: string; isInstructionalDay: boolean; reason?: string }[] = []
  for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) {
    const saturday = new Date(`${d}T00:00:00Z`).getUTCDay() === 6
    days.push(saturday ? { date: d, isInstructionalDay: false, reason: 'weekend' } : { date: d, isInstructionalDay: true })
  }
  return {
    schoolId,
    academicYearId,
    calendarSystem: 'bikram_sambat',
    schoolWeek: [0, 1, 2, 3, 4, 5],
    startDate: from,
    endDate: to,
    instructionalDays: days.filter((d) => d.isInstructionalDay).length,
    months: [],
    days,
    ...(include.includes('blocks') && { blocks: BLOCKS.filter((b) => within(from, to, b.startDate, b.endDate)) }),
    ...(include.includes('fees') && { fees: FEES.filter((f) => f.date >= from && f.date <= to) }),
    ...(include.includes('leave') && { leave: LEAVE.filter((l) => l.date >= from && l.date <= to) }),
    ...(include.includes('exams') && { exams: [] }),
  }
}

/** The teacher's own periods (design RA_DAY): a class and a room in five of the eight periods, Sunday to Friday. */
const OWN: readonly [string, number][] = [['10 A', 13], ['8 A', 13], ['7 B', 12], ['9 A', 13]]
const SLOTS: readonly [string, string][] = [['09:30', '10:15'], ['10:15', '11:00'], ['11:00', '11:45'], ['12:15', '13:00'], ['13:00', '13:45'], ['13:45', '14:30'], ['14:30', '15:15'], ['15:15', '16:00']]

function ownPeriods(from: string, to: string) {
  const items = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay()
    if (dow === 6) continue
    for (const [slot, pick] of [[0, 0], [1, 1], [2, 2], [4, 3], [6, 0]] as const) {
      const [section, room] = OWN[(pick + dow) % 4]!
      const index = (slot + dow) % 8
      const [startTime, endTime] = SLOTS[index]!
      items.push({
        date: d,
        startTime,
        endTime,
        classPeriodId: `00000004-0000-4000-8000-0000000000${String(index + 1).padStart(2, '0')}`,
        order: index + 1,
        sectionId: `sec-${section.replace(' ', '')}`,
        sectionName: section,
        periodName: `Period ${index + 1}`,
        room: String(room),
        courseName: 'Maths',
        staff: [],
        cover: null,
        attendanceTaken: null,
      })
    }
  }
  return items
}


const CLASSES = ['Nursery', 'LKG', 'UKG', '1 A', '1 B', '2 A', '2 B', '3 A', '3 B', '4 A', '4 B', '5 A', '5 B', '6 A', '6 B', '6 C', '7 A', '7 B', '7 C', '8 A', '8 B', '8 C', '9 A', '9 B', '10 A', '10 B']
const SUBJECTS = ['Nepali', 'Maths', 'Science', 'English', 'Art', 'Social']
const TEACHERS = ['Mina Rai', 'Deepa Karki', 'Anita Gurung', 'Aarati Thapa', 'Anil Shrestha', 'Sabina Lama', 'Gopal Khadka', 'Bimala Shahi', 'Suman Thapa', 'Rajan Shrestha', 'Laxmi Pandey', 'Pooja Lama']
const COVERS: Record<string, string> = { '0:6 A': 'Bikash Lama', '1:7 B': 'Bikash Lama', '6:6 C': 'Bikash Lama', '2:8 B': 'Bikash Lama' }
const BELL_IDS = BELL.map((_, i) => `00000004-0000-4000-8000-0000000000${String(i + 1).padStart(2, '0')}`)
const LESSON_BELL = [0, 1, 2, 4, 5, 6, 7, 8]

function schoolDay(date: string) {
  const periods = CLASSES.flatMap((name, ci) =>
    LESSON_BELL.map((bi, p) => {
      const [startTime, endTime] = [BELL[bi]![1], BELL[bi]![2]]
      const teacher = TEACHERS[(ci * 7 + p * 5) % TEACHERS.length]!
      const noTeacher = p === 1 && name === '4 A'
      const cover = COVERS[`${p}:${name}`]
      return {
        order: p + 1,
        classPeriodId: BELL_IDS[bi]!,
        periodName: `Period ${p + 1}`,
        startTime,
        endTime,
        sectionId: `sec-${name.replace(' ', '')}`,
        sectionName: name,
        courseName: SUBJECTS[(ci + p) % SUBJECTS.length]!,
        room: String(1 + (ci % 13)),
        staff: noTeacher ? [] : [{ staffId: `staff-${teacher}`, name: teacher, role: 'primary' }],
        cover: cover ? { substituteStaffId: 'staff-bikash', substituteName: cover, absentStaffId: `staff-${teacher}` } : null,
        coverNeeded: noTeacher ? { absentStaffId: 'staff-pooja', absentName: 'Pooja Lama' } : null,
        attendanceTaken: p === 0 ? !(name === '5 A' || name === '7 B') : p === 1 ? false : null,
      }
    }),
  )
  return { date, schoolId, isSchoolDay: true, bell: { bellScheduleId: null, name: 'Regular', dayType: null, source: 'class_periods' }, periods, teacherLoad: [] }
}

export const shellCalendarScenarios: Record<string, RequestHandler[]> = {
  'shell-calendar-week:default': [
    http.get(`${API}/schools/:schoolId/class-periods`, () => HttpResponse.json(classPeriods())),
    http.get(`${API}/academics/attendance/school-calendar`, ({ request }) => HttpResponse.json(ledger(new URL(request.url)))),
    http.get(`${API}/calendar-blocks`, ({ request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('from') ?? WEEK_FIRST
      const to = url.searchParams.get('to') ?? addDays(WEEK_FIRST, 6)
      return HttpResponse.json({ items: BLOCKS.filter((b) => within(from, to, b.startDate, b.endDate)), hasMore: false })
    }),
    http.get(`${API}/schools/:schoolId/academic-years/:yearId/grading-periods`, () =>
      HttpResponse.json({ items: [{ termId: 'term-2', name: 'Second term', startDate: '2026-11-16', endDate: '2027-02-12', isActive: true }] }),
    ),
    http.get(`${API}/academics/sections`, ({ request }) => {
      const url = new URL(request.url)
      const from = url.searchParams.get('from')
      const to = url.searchParams.get('to')
      if (url.searchParams.get('view') !== 'timetable' || !from || !to) return undefined
      return HttpResponse.json({ schoolId, from, to, scope: url.searchParams.get('scope') ?? 'me', items: ownPeriods(from, to), nonSchoolDates: [] })
    }),
  ],
}

/** The design's Wednesday for the teacher: period index, class, room. */
const TEACHER_DAY: readonly [number, string, number][] = [[0, '10 A', 13], [1, '8 A', 13], [2, '7 B', 12], [4, '9 A', 13], [6, '10 A', 13]]

const weekHandlers = shellCalendarScenarios['shell-calendar-week:default']!
shellCalendarScenarios['shell-calendar-day:default'] = [
  http.get(`${API}/academics/sections`, ({ request }) => {
    const url = new URL(request.url)
    const date = url.searchParams.get('date')
    if (url.searchParams.get('view') !== 'timetable' || url.searchParams.get('scope') !== 'school' || !date) return undefined
    return HttpResponse.json(schoolDay(date))
  }),
  http.get(`${API}/academics/sections`, ({ request }) => {
    const url = new URL(request.url)
    const from = url.searchParams.get('from')
    if (url.searchParams.get('view') !== 'timetable' || url.searchParams.get('scope') !== 'me' || !from || from !== url.searchParams.get('to')) return undefined
    const items = TEACHER_DAY.map(([p, section, room]) => {
      const bi = LESSON_BELL[p]!
      return {
        date: from,
        startTime: BELL[bi]![1],
        endTime: BELL[bi]![2],
        classPeriodId: BELL_IDS[bi]!,
        order: p + 1,
        sectionId: `sec-${section.replace(' ', '')}`,
        sectionName: section,
        periodName: `Period ${p + 1}`,
        room: String(room),
        courseName: 'Maths',
        staff: [],
        cover: null,
        attendanceTaken: null,
      }
    })
    return HttpResponse.json({ schoolId, from, to: from, scope: 'me', items, nonSchoolDates: [] })
  }),
  ...weekHandlers,
]
