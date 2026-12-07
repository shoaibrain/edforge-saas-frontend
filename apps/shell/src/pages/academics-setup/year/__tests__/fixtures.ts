/**
 * A BS 2083 year shaped as the server sends it: the ADR-04 ledger for the
 * whole year (Sun–Fri, Saturday off, summer vacation 1–10 Shrawan, Dashain
 * 1–10 Kartik, Tihar 25–27 Kartik, two single holidays), four terms from the
 * grading periods and the calendar dates that name the closures. The ledger's
 * months and total are counted from its days, as the server counts them.
 */
import { bsRange, bsToGregorian } from '@edforge/date-utils'

export const SCHOOL = 'school-hill'
export const YEAR_ID = 'year-2083'
export const NEXT_YEAR_ID = 'year-2084'

const range = (y: number, m: number) => bsRange(y, m)!
const bs = (y: number, m: number, d: number) => bsToGregorian(y, m, d)
const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

const YEAR = bsRange(2083)!

const CLOSURES: { name: string; reason: 'vacation' | 'holiday'; from: string; to: string }[] = [
  { name: 'Summer vacation', reason: 'vacation', from: bs(2083, 4, 1), to: bs(2083, 4, 10) },
  { name: 'Dashain', reason: 'holiday', from: bs(2083, 7, 1), to: bs(2083, 7, 10) },
  { name: 'Tihar', reason: 'holiday', from: bs(2083, 7, 25), to: bs(2083, 7, 27) },
  { name: 'Buddha Jayanti', reason: 'holiday', from: bs(2083, 1, 18), to: bs(2083, 1, 18) },
  { name: 'Bibah Panchami', reason: 'holiday', from: bs(2083, 8, 10), to: bs(2083, 8, 10) },
]

function closureOn(iso: string) {
  return CLOSURES.find((c) => c.from <= iso && iso <= c.to)
}

export function ledger2083() {
  const days: { date: string; weekday: number; calendarDate: string; isInstructionalDay: boolean; reason?: string; source: 'calendar' | 'week'; name?: string }[] = []
  for (let d = YEAR.start; d <= YEAR.end; d = addDays(d, 1)) {
    const weekday = new Date(`${d}T00:00:00Z`).getUTCDay()
    const closure = closureOn(d)
    if (closure) days.push({ date: d, weekday, calendarDate: d, isInstructionalDay: false, reason: closure.reason, source: 'calendar', name: closure.name })
    else if (weekday === 6) days.push({ date: d, weekday, calendarDate: d, isInstructionalDay: false, reason: 'weekend', source: 'week' })
    else days.push({ date: d, weekday, calendarDate: d, isInstructionalDay: true, source: 'week' })
  }
  const months = Array.from({ length: 12 }, (_, i) => {
    const r = range(2083, i + 1)
    return {
      calendarMonth: `2083-${String(i + 1).padStart(2, '0')}`,
      startDate: r.start,
      endDate: r.end,
      instructionalDays: days.filter((d) => d.isInstructionalDay && r.start <= d.date && d.date <= r.end).length,
    }
  })
  return {
    schoolId: SCHOOL,
    academicYearId: YEAR_ID,
    calendarSystem: 'bikram_sambat' as const,
    schoolWeek: [0, 1, 2, 3, 4, 5],
    startDate: YEAR.start,
    endDate: YEAR.end,
    instructionalDays: days.filter((d) => d.isInstructionalDay).length,
    months,
    days,
  }
}

export const YEARS = [
  { id: YEAR_ID, yearId: YEAR_ID, schoolId: SCHOOL, name: '2083', status: 'active', isCurrent: true, startDate: YEAR.start, endDate: YEAR.end },
  { id: NEXT_YEAR_ID, yearId: NEXT_YEAR_ID, schoolId: SCHOOL, name: '2084', status: 'planning', isCurrent: false, startDate: bsRange(2084)!.start, endDate: bsRange(2084)!.end },
]

export const PERIODS = [
  { id: 'gp-1', name: 'Term 1', sequence: 1, startDate: range(2083, 1).start, endDate: range(2083, 4).end, examStartDate: bs(2083, 3, 25), examEndDate: bs(2083, 3, 31) },
  { id: 'gp-2', name: 'Term 2', sequence: 2, startDate: range(2083, 5).start, endDate: range(2083, 7).end, examStartDate: bs(2083, 6, 19), examEndDate: bs(2083, 6, 23) },
  { id: 'gp-3', name: 'Term 3', sequence: 3, startDate: range(2083, 8).start, endDate: range(2083, 10).end, examStartDate: bs(2083, 10, 24), examEndDate: bs(2083, 10, 29) },
  { id: 'gp-4', name: 'Term 4', sequence: 4, startDate: range(2083, 11).start, endDate: range(2083, 12).end },
]

/**
 * Four terms where a short one sits inside Bhadra between its neighbours
 * (#976 QA P1-5): Term 1 ends 15 Bhadra, the short term runs 16–25 Bhadra
 * and Term 2 starts 26 Bhadra, so three bands share the Bhadra column.
 */
export const PERIODS_WITH_SHORT = [
  { id: 'gp-1', name: 'Term 1', sequence: 1, startDate: range(2083, 1).start, endDate: bs(2083, 5, 15) },
  { id: 'gp-short', name: 'Bridge term', sequence: 2, startDate: bs(2083, 5, 16), endDate: bs(2083, 5, 25) },
  { id: 'gp-2', name: 'Term 2', sequence: 3, startDate: bs(2083, 5, 26), endDate: range(2083, 9).end },
  { id: 'gp-3', name: 'Term 3', sequence: 4, startDate: range(2083, 10).start, endDate: range(2083, 12).end },
]

export function calendarDates2083() {
  const items: { date: string; calendarEvents: { eventType: string; description: string }[] }[] = []
  for (const c of CLOSURES) {
    for (let d = c.from; d <= c.to; d = addDays(d, 1)) items.push({ date: d, calendarEvents: [{ eventType: c.reason === 'vacation' ? 'break' : 'holiday', description: c.name }] })
  }
  return { items, hasMore: false }
}

/**
 * The year's holidays and breaks as `GET /calendar-blocks` lists them
 * (S5-02, #976 QA P1-4), with an exam week block that is not a holiday.
 */
export function blocks2083() {
  return [
    ...CLOSURES.map((c) => ({
      blockId: `hol-${c.name.toLowerCase().replace(/\s+/g, '-')}`,
      blockName: c.name,
      blockDescriptor: c.reason === 'vacation' ? ('school_vacation' as const) : ('religious_festival' as const),
      startDate: c.from,
      endDate: c.to,
      childEventType: c.reason === 'vacation' ? ('break' as const) : ('holiday' as const),
      childDateCount: Math.round((Date.parse(c.to) - Date.parse(c.from)) / 86_400_000) + 1,
    })),
    {
      blockId: 'blk-exams-3',
      blockName: 'Term 3 exams',
      blockDescriptor: 'exam_block' as const,
      startDate: bs(2083, 10, 24),
      endDate: bs(2083, 10, 29),
      childEventType: 'exam_window' as const,
      childDateCount: 6,
    },
  ]
}

/** 16 Mangsir 2083. */
export const TODAY = '2026-12-01'
