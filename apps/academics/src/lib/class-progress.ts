/** What a classroom's attendance says over a term: by day, by weekday and by student. */

export interface DayMarks {
  date: string
  items: readonly { studentId: string; status: string }[]
}

const AWAY = new Set(['absent', 'excused'])
const pct = (here: number, marked: number) => Math.round((here / marked) * 100)
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

export function classProgress(days: readonly DayMarks[], linePct: number) {
  const byDay = days
    .filter((d) => d.items.length > 0)
    .map((d) => {
      const here = d.items.filter((i) => !AWAY.has(i.status)).length
      return { date: d.date, here, marked: d.items.length, pct: pct(here, d.items.length) }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const total = (rows: typeof byDay) => pct(rows.reduce((n, d) => n + d.here, 0), rows.reduce((n, d) => n + d.marked, 0))
  const weekdays = [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => {
    const rows = byDay.filter((d) => weekdayOf(d.date) === weekday)
    return rows.length ? [{ weekday, pct: total(rows), date: rows[0].date }] : []
  })

  const students = new Map<string, { marked: number; away: string[]; late: string[]; last: string[] }>()
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const { studentId, status } of day.items) {
      const s = students.get(studentId) ?? { marked: 0, away: [], late: [], last: [] }
      s.marked += 1
      if (AWAY.has(status)) s.away.push(day.date)
      if (status === 'late') s.late.push(day.date)
      s.last.push(status)
      students.set(studentId, s)
    }
  }
  const look = [...students]
    .flatMap(([studentId, s]) => {
      const low = pct(s.marked - s.away.length, s.marked) < linePct
      if (!low && s.late.length < 3) return []
      const worst = [0, 1, 2, 3, 4, 5, 6]
        .map((weekday) => ({ weekday, date: s.away.find((d) => weekdayOf(d) === weekday) ?? '', count: s.away.filter((d) => weekdayOf(d) === weekday).length }))
        .sort((a, b) => b.count - a.count)[0]
      return [{
        studentId,
        low,
        away: s.away.length,
        late: s.late.length,
        /** The weekday at least half the days away fall on. */
        mostly: worst.count >= 3 && worst.count * 2 >= s.away.length ? worst : undefined,
        last: s.last.slice(-20),
      }]
    })
    .sort((a, b) => b.away - a.away || b.late - a.late)

  return { byDay, pct: byDay.length ? total(byDay) : null, weekdays, look }
}

/** `from`..`to` cut into stretches the range read takes. */
export function ranges(from: string, to: string, size: number) {
  const out: { from: string; to: string }[] = []
  const add = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  for (let start = from; start <= to; start = add(start, size)) {
    const end = add(start, size - 1)
    out.push({ from: start, to: end < to ? end : to })
  }
  return out
}
