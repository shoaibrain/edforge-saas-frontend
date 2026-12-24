/** The counselor's "To follow up" rows, from absences that carry no reason, note or leave (edforge #2393). */
import type { AttendanceFollowUpsResponse } from '@aibrains/shared-types'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

/** A weekday within the last week, a date before that. */
function dayName(iso: string, today: string): string {
  const d = new Date(ms(iso))
  return ms(today) - d.getTime() < 7 * 86_400_000 ? WEEKDAYS[d.getUTCDay()] : `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

export function absenceLine(item: { absentDates: readonly string[]; absentToday: boolean }, schoolDays: readonly string[], today: string): string {
  const days = [...item.absentDates].sort()
  const first = days[0]
  if (!first) return 'Absent with no note yet'
  if (days.length === 1) return `Absent ${item.absentToday ? 'today' : dayName(first, today)} · no note yet`
  // "Monday to today" only when no school day in between was attended.
  const span = schoolDays.filter((d) => d >= first && d <= today)
  if (item.absentToday && span.length === days.length) return `Absent ${dayName(first, today)} to today · no note yet`
  return `Absent ${days.length} days since ${dayName(first, today)} · no note yet`
}

export function followUpRows(data: AttendanceFollowUpsResponse) {
  return data.items.map((i) => {
    const grade = i.gradeLevel && (/^\d+$/.test(i.gradeLevel) ? `Grade ${i.gradeLevel}` : i.gradeLevel)
    return { studentId: i.studentId, name: i.studentName, title: [i.studentName, grade].filter(Boolean).join(', '), sub: absenceLine(i, data.schoolDays, data.date) }
  })
}
