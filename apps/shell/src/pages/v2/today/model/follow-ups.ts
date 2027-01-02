/**
 * The counselor's "To follow up" rows: absences that carry no reason, note or
 * leave (edforge #2393), then students of the watch list over a school line
 * (edforge #2499).
 */
import { formatSchoolDate, schoolDayOf } from '@edforge/date-utils'
import type { AttendanceFollowUpsResponse, WatchListItem, WatchListReason } from '@aibrains/shared-types'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

/** A weekday within the last week, a date before that. */
function dayName(iso: string, today: string): string {
  const d = new Date(ms(iso))
  return ms(today) - d.getTime() < 7 * 86_400_000 ? WEEKDAYS[d.getUTCDay()] : formatSchoolDate(iso, 'monthDay')
}

function absenceLine(item: { absentDates: readonly string[]; absentToday: boolean }, schoolDays: readonly string[], today: string): string {
  const days = [...item.absentDates].sort()
  const first = days[0]
  if (!first) return 'Absent with no note yet'
  if (days.length === 1) return `Absent ${item.absentToday ? 'today' : dayName(first, today)} · no note yet`
  // "Monday to today" only when no school day in between was attended.
  const span = schoolDays.filter((d) => d >= first && d <= today)
  if (item.absentToday && span.length === days.length) return `Absent ${dayName(first, today)} to today · no note yet`
  return `Absent ${days.length} days since ${dayName(first, today)} · no note yet`
}

const gradeText = (gradeLevel: string | undefined, letter?: string) => {
  const grade = gradeLevel && (/^\d+$/.test(gradeLevel) ? `Grade ${gradeLevel}` : gradeLevel)
  return grade && [grade, letter].filter(Boolean).join(' ')
}

export interface FollowRow {
  studentId: string
  name: string
  title: string
  sub: string
  /** Something to follow up, not only a name on the list. */
  flagged: boolean
}

export function followUpRows(data: AttendanceFollowUpsResponse): FollowRow[] {
  return data.items.map((i) => ({ studentId: i.studentId, name: i.studentName, title: [i.studentName, gradeText(i.gradeLevel)].filter(Boolean).join(', '), sub: absenceLine(i, data.schoolDays, data.date), flagged: true }))
}

function reasonLine(r: WatchListReason): string {
  if (r.rule === 'attendance_below') return `Attendance ${r.value}% this year, below ${r.line}%`
  if (r.rule === 'absent_days') return `Absent ${r.value} days this month`
  const by = r.mine ? ' by you' : r.addedByName ? ` by ${r.addedByName}` : ''
  return `Added${by} on ${formatSchoolDate(schoolDayOf(r.addedAt) ?? '', 'monthDay')}`
}

export function watchRows(items: readonly WatchListItem[]): FollowRow[] {
  return items.map((i) => {
    const lines = i.reasons.filter((r) => r.rule !== 'added')
    return {
      studentId: i.studentId,
      name: i.studentName,
      title: [i.studentName, gradeText(i.gradeLevel, i.sectionLetter)].filter(Boolean).join(', '),
      sub: (lines.length ? lines : i.reasons).map(reasonLine).join(' · '),
      flagged: lines.length > 0,
    }
  })
}
