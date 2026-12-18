/**
 * MSW scenarios for the Shell's approved screens, named `<manifest screen id>:<state>`.
 * The review school's module defaults (e2e/fixtures/review-school.ts) answer every
 * other read; a scenario lists only what its frame draws differently.
 *
 *   await mockReviewSchool(page, { persona: 'admin', scenario: 'shell-today-today:default' })
 *
 * Test only: never import this from application code.
 */

import { delay, http, HttpResponse, type RequestHandler } from 'msw'
import { REVIEW_IDS, REVIEW_SCHOOL, REVIEW_TODAY, type ReviewSchool } from '../fixtures/review-school'
import { attendanceOverview } from '../fixtures/review-school-api'
import { dashboardSummary, paymentsSummary, reviewWorld } from '../fixtures/finance-review'

/** The Today frame's clock: Wednesday 1 Poush 2083, 10:48 AM in Kathmandu (design-review/src/shell/kit.js NOW). */
const TODAY_NOW = '2026-12-16T05:03:00.000Z'

/** The frame's bell schedule (today.js): eight periods, a break after the third, home at 4:00 PM. */
function todayPeriods() {
  const slot = (i: number, name: string, startTime: string, endTime: string, periodType = 'instructional') => ({
    periodId: `review-period-${i}`,
    schoolId: REVIEW_IDS.schoolId,
    classPeriodName: name,
    startTime,
    endTime,
    periodType,
    sortOrder: i,
  })
  return {
    items: [
      slot(1, 'Period 1', '09:30', '10:15'),
      slot(2, 'Period 2', '10:15', '11:00'),
      slot(3, 'Period 3', '11:00', '11:45'),
      slot(4, 'Break', '11:45', '12:15', 'recess'),
      slot(5, 'Period 4', '12:15', '13:00'),
      slot(6, 'Period 5', '13:00', '13:45'),
      slot(7, 'Period 6', '13:45', '14:30'),
      slot(8, 'Period 7', '14:30', '15:15'),
      slot(9, 'Period 8', '15:15', '16:00'),
    ],
    hasMore: false,
  }
}

/** The frame's morning: every class marked but Grade 7 B and Grade 5 A, and 412 of the 438 in. */
function todaySchool(): ReviewSchool {
  const open = ['7 B', '5 A']
  const rank = (s: ReviewSchool['sections'][number]) => {
    const i = open.indexOf(`${s.grade.key} ${s.section}`)
    return i < 0 ? open.length : i
  }
  return {
    ...REVIEW_SCHOOL,
    // The frame names them in this order, so the overview lists them first.
    sections: [...REVIEW_SCHOOL.sections].sort((a, b) => rank(a) - rank(b)).map((s) => {
      if (rank(s) < open.length) return { ...s, marked: false, present: null }
      return s.marked ? s : { ...s, marked: true, present: s.students }
    }),
  }
}

function todayOverview(allIn = false) {
  const school = allIn ? { ...REVIEW_SCHOOL, sections: REVIEW_SCHOOL.sections.map((s) => ({ ...s, marked: true, present: s.students })) } : todaySchool()
  const o = attendanceOverview(school)
  const recorded = school.sections.filter((s) => s.marked).reduce((n, s) => n + s.students, 0)
  const present = allIn ? recorded : 412
  return { ...o, todaySummary: { ...o.todaySummary, totalRecorded: recorded, present, absent: recorded - present } }
}

/** 52 on staff, 5 away today, everyone able to sign in (the frame's 47 of 52). */
const todayStaff = {
  schoolId: REVIEW_IDS.schoolId,
  total: 52,
  byRole: { teacher: { active: 44, inactive: 0 }, staff: { active: 8, inactive: 0 } },
  byEmploymentStatus: { active: 52, on_leave: 0, suspended: 0, terminated: 0, retired: 0, resigned: 0 },
  byEmploymentType: { full_time: 52, part_time: 0, contract: 0, temporary: 0, volunteer: 0 },
  byAccessStatus: { none: 0, invited: 0, active: 52, disabled: 0 },
  byAccessStatusScope: 'on_staff',
  awayToday: 5,
  notSignedInToday: 0,
}

/** The counter at 10:48: 14 payments, NPR 38,400; 12 invoices late, NPR 1,46,000. */
function todayMoney(late = true) {
  const w = reviewWorld()
  const base = dashboardSummary(w)
  const at = (h: number, m: number) => new Date(Date.UTC(2026, 11, 16, h, m) - (5 * 60 + 45) * 60_000).toISOString()
  return {
    ...base,
    agingReport: [
      { label: 'Current', minDays: 0, maxDays: 0, count: 120, amount: 2400000 },
      ...(late ? [{ label: '1-30', minDays: 1, maxDays: 30, count: 12, amount: 146000, accountCount: 12 }] : []),
    ],
    overdueAccounts: { over30: 0, asOf: REVIEW_TODAY },
    cashToday: { date: REVIEW_TODAY, total: 38400, paymentCount: 14, byMethod: { cash: 24300, khalti: 14100 }, lastPaymentAt: at(10, 46) },
    recentPayments: [
      { id: 'review-pay-today-1', amount: 12500, gateway: 'cash', status: 'completed', paidAt: at(10, 46), createdAt: at(10, 46), studentName: 'Aarati Tamang', gradeLevel: '4 A' },
      { id: 'review-pay-today-2', amount: 4800, gateway: 'khalti', status: 'completed', paidAt: at(10, 38), createdAt: at(10, 38), studentName: 'Bipin Thapa', gradeLevel: '8 A' },
    ],
  }
}

const A = '/api/academics'
const FIN = '/api/finance/schools/:schoolId'

const today = (state: 'default' | 'empty' | 'error' | 'loading' = 'default'): RequestHandler[] => [
  http.get('/api/schools/:schoolId/class-periods', () => HttpResponse.json(todayPeriods())),
  // Loading holds the attendance read, so the page stays on its placeholder.
  http.get(`${A}/attendance/overview`, async () => {
    if (state === 'loading') await delay('infinite')
    return HttpResponse.json(todayOverview(state === 'empty'))
  }),
  // School setup has nothing open in the frame's school.
  http.get(`${A}/sections`, ({ request }) => (new URL(request.url).searchParams.get('view') === 'attention' ? HttpResponse.json({ items: [], hasMore: false }) : undefined)),
  http.get('/api/staff/summary', () => HttpResponse.json(todayStaff)),
  http.get(`${FIN}/dashboard/summary`, () => (state === 'error' ? HttpResponse.json({ message: 'Internal error' }, { status: 500 }) : HttpResponse.json(todayMoney(state !== 'empty')))),
  http.get(`${FIN}/payments/summary`, () => HttpResponse.json({ ...paymentsSummary(reviewWorld()), netCollected: 273200 })),
]

export const shellScenarios: Record<string, RequestHandler[]> = {
  'shell-today-today:default': today(),
  // Every class marked and every student in; nothing late.
  'shell-today-today:empty': today('empty'),
  'shell-today-today:error': today('error'),
  'shell-today-today:loading': today('loading'),
}

/** A scenario whose frame is drawn at another moment than the review school's REVIEW_NOW. */
export const shellClock: Record<string, string> = {
  'shell-today-today:default': TODAY_NOW,
  'shell-today-today:empty': TODAY_NOW,
  'shell-today-today:error': TODAY_NOW,
  'shell-today-today:loading': TODAY_NOW,
}

/** The kit's three schools (design-review/src/shell/kit.js FEW): the frame's school line and switcher list them. */
const FEW_SCHOOLS = [
  { name: 'Scoggins Middle School', code: 'SMS-01', district: 'Kathmandu' },
  { name: 'Janata Secondary School', code: 'JSS-02', district: 'Dhading' },
  { name: 'Saraswati Secondary School', code: 'SSS-03', district: 'Lalitpur' },
]

/** A scenario whose person works in more schools than the review school alone; the first is the one open. */
export const shellSchools: Record<string, ReadonlyArray<{ name: string; code: string; district: string }>> = {
  'shell-today-today:default': FEW_SCHOOLS,
  'shell-today-today:empty': FEW_SCHOOLS,
  'shell-today-today:error': FEW_SCHOOLS,
  'shell-today-today:loading': FEW_SCHOOLS,
}
