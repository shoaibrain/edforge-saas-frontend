/**
 * The month table's sheet (P12, plan §7 "Staff attendance this month"), for
 * leaders who keep staff attendance: Person · the month as a strip ·
 * Late · Absent · Leave (the plan's four after the lead; In is the strip and the phone's words), presets Late 3 or more and Absent, a department and
 * a month, no ticks and no inline action. A row opens its quick look.
 */
import { Who, type SheetColumn, type TableSheet } from '@edforge/ui'
import { MONTH_PRESETS, type MonthPerson } from '../../lib/people'
import { StaffFace } from '../staff-list/staff-cells'
import { AbsentCell, DayBars, LateCell, LeaveCell, WorstMark } from './month-cells'

type T = (key: string, options?: Record<string, unknown>) => string

export interface MonthSheetOptions {
  t: T
  archetype: string | null
  /** The strip column's head: the month's name. */
  monthName: string
  departments: ReadonlyArray<{ value: string; label: string }>
  months: ReadonlyArray<{ value: string; label: string }>
  /** Every month choice's label for "no month chosen": the school's current month. */
  currentMonth: string
  jobOf: (p: MonthPerson) => string
  wordsOf: (p: MonthPerson) => string
}

export function monthSheet(o: MonthSheetOptions): TableSheet<MonthPerson> {
  const { t } = o
  const face = (p: MonthPerson) => <StaffFace row={p.row} />
  const num = (id: string, label: string, value: (p: MonthPerson) => number, cell: SheetColumn<MonthPerson>['cell']): SheetColumn<MonthPerson> => ({ id, label, cell, sortKey: id, sortValue: value, align: 'end' })
  return {
    id: 'people.attendance.month',
    job: {
      brings: 'Who is often late or away this month, before pay is worked out',
      decides: 'Who to talk to',
      next: 'Open the person, message them, or mark today',
    },
    label: t('attendance.title'),
    noun: t('staffDir.noun'),
    rowId: (p) => p.row.id,
    lead: {
      id: 'person',
      label: t('attendanceMonth.col.person'),
      name: (p) => p.row.name,
      cell: (p) => <Who face={face(p)} name={p.row.name} sub={o.jobOf(p)} />,
      sortKey: 'name',
      sortValue: (p) => p.row.name,
    },
    columns: [
      { id: 'month', label: o.monthName, cell: (p) => <DayBars person={p} archetype={o.archetype} /> },
      num('late', t('attendanceMonth.col.late'), (p) => p.lateDays, (p) => <LateCell person={p} />),
      num('absent', t('attendanceMonth.col.absent'), (p) => p.absentDays, (p) => <AbsentCell person={p} />),
      num('leave', t('attendanceMonth.col.leave'), (p) => p.leaveDays, (p) => <LeaveCell person={p} />),
    ],
    phone: {
      face,
      title: (p) => p.row.name,
      sub: (p) => o.wordsOf(p),
      value: (p) => <WorstMark person={p} />,
    },
    card: {
      who: (p) => <Who face={face(p)} name={p.row.name} sub={o.jobOf(p)} />,
      foot: (p) => <span className="text-sm text-[rgb(var(--text-secondary))]">{o.wordsOf(p)}</span>,
    },
    search: { placeholder: t('attendanceMonth.search') },
    presets: {
      key: 'show',
      all: t('attendanceMonth.all'),
      choices: MONTH_PRESETS.map((v) => ({ value: v, label: t(`attendanceMonth.preset.${v}`) })),
    },
    filters: [
      ...(o.departments.length ? [{ key: 'dept', label: t('staffDir.department'), all: t('staffDir.all'), choices: o.departments }] : []),
      { key: 'month', label: t('attendanceMonth.month'), all: o.currentMonth, choices: o.months },
    ],
    rowTap: 'quick',
    quickLook: ['Late days with the time', 'Absences with their note', 'Leave days by type', 'Message'],
  }
}
