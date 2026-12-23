import type { SchoolYear } from '../school-year'

const DAY = 86_400_000
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Every day of a span, open Monday to Friday but for the named closed days. */
export function daysOf(start: string, end: string, closed: Record<string, string> = {}): SchoolYear['days'] {
  const days: SchoolYear['days'] = []
  for (let ms = Date.parse(start); ms <= Date.parse(end); ms += DAY) {
    const date = isoOf(ms)
    const weekday = new Date(ms).getUTCDay()
    const name = closed[date]
    const reason = weekday === 0 || weekday === 6 ? 'weekend' : name === undefined ? undefined : 'holiday'
    days.push({ date, weekday, calendarDate: date, isInstructionalDay: !reason, source: 'calendar', ...(reason && { reason }), ...(name && { name }) })
  }
  return days
}

const between = (start: string, end: string, name: string) => Object.fromEntries(daysOf(start, end).map((day) => [day.date, name]))

/** Alder Ridge School's winter term, 2026–27. */
export function winter(more: Partial<SchoolYear> = {}): SchoolYear {
  return {
    academicYearId: 'y1',
    startDate: '2026-11-23',
    endDate: '2027-03-12',
    schoolWeek: [1, 2, 3, 4, 5],
    days: daysOf('2026-11-23', '2027-03-12', { ...between('2026-12-21', '2027-01-01', 'Winter break'), '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': 'Presidents’ Day', '2027-02-19': 'Staff learning day' }),
    blocks: [
      { blockId: 'b1', blockName: 'Winter break', blockDescriptor: 'school_vacation', startDate: '2026-12-21', endDate: '2027-01-01', childEventType: 'break' },
      { blockId: 'b2', blockName: 'Staff learning day', blockDescriptor: 'other', startDate: '2027-02-19', endDate: '2027-02-19', childEventType: 'in_service' },
      { blockId: 'b3', blockName: 'Black History Month assembly', blockDescriptor: 'other', startDate: '2027-02-08', endDate: '2027-02-08', childEventType: 'school_program' },
      { blockId: 'b4', blockName: 'Parent-teacher meetings', blockDescriptor: 'other', startDate: '2027-02-11', endDate: '2027-02-11', childEventType: 'conference_day' },
      { blockId: 'b5', blockName: 'Early finish', blockDescriptor: 'other', startDate: '2027-02-12', endDate: '2027-02-12', childEventType: 'early_release' },
      { blockId: 'b6', blockName: 'Winter term exams', blockDescriptor: 'exam_block', startDate: '2027-02-12', endDate: '2027-02-18' },
    ],
    terms: [
      { termId: 't1', name: 'Winter term', startDate: '2026-11-30', endDate: '2027-02-26', examStartDate: '2027-02-12', examEndDate: '2027-02-18' },
      { termId: 't2', name: 'Spring term', startDate: '2027-03-01', endDate: '2027-06-11' },
    ],
    exams: [
      { examId: 'e1', examName: 'Winter term exams, Grades 6 to 8', examType: 'term', status: 'scheduled', termId: 't1', startDate: '2027-02-12', endDate: '2027-02-18' },
      { examId: 'e2', examName: 'Not ready yet', examType: 'term', status: 'draft', termId: 't2', startDate: '2027-06-01', endDate: '2027-06-04' },
    ],
    fees: [
      { date: '2027-02-10', feeStructureId: 'f1', name: 'Tuition, Grades 6 to 8', feeType: 'tuition', frequency: 'monthly' },
      { date: '2027-02-10', feeStructureId: 'f2', name: 'Bus', feeType: 'transport', frequency: 'monthly' },
      { date: '2027-03-10', feeStructureId: 'f2', name: 'Bus', feeType: 'transport', frequency: 'monthly' },
    ],
    ...more,
  }
}
