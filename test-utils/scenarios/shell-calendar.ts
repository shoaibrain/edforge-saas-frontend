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
