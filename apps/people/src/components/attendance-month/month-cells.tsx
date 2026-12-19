/**
 * The month table's cells (P12): the strip of a person's school days, and
 * the counts beside it. Only late and absent days carry status colour; in is
 * a quiet grey, approved leave a darker grey, a closed day an outline.
 */
import { useTranslation } from '@edforge/i18n'
import { localDigits, periodClockLabel, useSchoolDate } from '@edforge/date-utils'
import { StatusWord, cn } from '@edforge/ui'
import { leaveTypeKey, OFTEN_LATE, type DayMark, type MonthDay, type MonthPerson } from '../../lib/people'

const BAR: Record<DayMark, string> = {
  in: 'bg-[rgb(var(--text-primary)/0.16)]',
  leave: 'bg-[rgb(var(--text-primary)/0.55)]',
  late: 'bg-[rgb(var(--state-warning-mark))]',
  absent: 'bg-[rgb(var(--state-danger-mark))]',
  closed: 'bg-transparent ring-1 ring-inset ring-[rgb(var(--border-secondary))]',
  unmarked: 'bg-[rgb(var(--text-primary)/0.06)]',
}

/** What a day says on hover, in the school's calendar. */
function useDayWords(archetype: string | null) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  return (d: MonthDay): string => {
    const date = format(d.day, 'monthDay')
    const time = d.at ? periodClockLabel(d.at, i18n.language) : undefined
    switch (d.mark) {
      case 'closed':
        return t('attendanceMonth.strip.closed', { date })
      case 'unmarked':
        return t('attendanceMonth.strip.unmarked', { date })
      case 'in':
        return d.half ? t('attendanceMonth.strip.half', { date }) : time ? t('attendanceMonth.strip.inAt', { date, time }) : t('attendanceMonth.strip.in', { date })
      case 'late':
        return time ? t('attendanceMonth.strip.lateAt', { date, time }) : t('attendanceMonth.strip.late', { date })
      case 'absent':
        return d.note ? t('attendanceMonth.strip.absentNote', { date, note: d.note }) : t('attendanceMonth.strip.absent', { date })
      case 'leave':
        return d.leaveType ? t('attendanceMonth.strip.leaveType', { date, type: t(leaveTypeKey(d.leaveType, archetype)) }) : t('attendanceMonth.strip.leave', { date })
    }
  }
}

export function DayBars({ person, archetype }: { person: MonthPerson; archetype: string | null }) {
  const { t, i18n } = useTranslation('people')
  const words = useDayWords(archetype)
  const n = (v: number) => localDigits(v, i18n.language)
  return (
    <span
      role="img"
      aria-label={t('attendanceMonth.strip.label', { name: person.row.name, in: n(person.inDays), late: n(person.lateDays), absent: n(person.absentDays), leave: n(person.leaveDays) })}
      className="inline-flex gap-0.5"
    >
      {person.days.map((d) => (
        <i key={d.day} title={words(d)} className={cn('block h-5 w-1.25 rounded-sm', BAR[d.mark])} />
      ))}
    </span>
  )
}

function Count({ value }: { value: number }) {
  const { i18n } = useTranslation('people')
  return <span className={cn('tabular-nums', value === 0 && 'text-[rgb(var(--text-tertiary))]')}>{localDigits(value, i18n.language)}</span>
}

export const InCell = ({ person }: { person: MonthPerson }) => <Count value={person.inDays} />

export function LateCell({ person }: { person: MonthPerson }) {
  const { t, i18n } = useTranslation('people')
  const v = person.lateDays
  return v >= OFTEN_LATE ? <StatusWord tone="warning" label={t('attendanceMonth.cell.late', { count: v, n: localDigits(v, i18n.language) })} /> : <Count value={v} />
}

export function AbsentCell({ person }: { person: MonthPerson }) {
  const { t, i18n } = useTranslation('people')
  const v = person.absentDays
  return v > 0 ? <StatusWord tone="danger" label={t('attendanceMonth.cell.absent', { count: v, n: localDigits(v, i18n.language) })} /> : <Count value={0} />
}

export const LeaveCell = ({ person }: { person: MonthPerson }) => <Count value={person.leaveDays} />

/** "21 in · 4 late": the words a phone row reads, leaving out what is zero. */
export function useMonthWords() {
  const { t, i18n } = useTranslation('people')
  const n = (v: number) => localDigits(v, i18n.language)
  return (p: MonthPerson): string =>
    [t('attendanceMonth.words.in', { n: n(p.inDays) }), p.lateDays > 0 && t('attendanceMonth.words.late', { n: n(p.lateDays) }), p.absentDays > 0 && t('attendanceMonth.words.absent', { n: n(p.absentDays) }), p.leaveDays > 0 && t('attendanceMonth.words.leave', { n: n(p.leaveDays) })]
      .filter(Boolean)
      .join(' · ')
}

/** The worst mark of the month on a phone row: absent first, then often late. */
export function WorstMark({ person }: { person: MonthPerson }) {
  const { t } = useTranslation('people')
  if (person.absentDays > 0) return <StatusWord tone="danger" label={t('attendance.phone.day.notInPill')} />
  if (person.lateDays >= OFTEN_LATE) return <StatusWord tone="warning" label={t('attendanceMonth.cell.often')} />
  return null
}
