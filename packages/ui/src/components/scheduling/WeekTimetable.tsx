/**
 * A read-only week (#1051): school days across, periods down, each cell what
 * meets then. The class page shows one classroom's week; a teacher's page
 * shows every classroom they teach, a support role marked as such.
 */
import { cn } from '../../utils'

export interface WeekTimetableCell {
  dayId: string
  periodId: string
  title: string
  subtitle?: string
  /** A class the person supports rather than leads. */
  support?: boolean
}

export interface WeekTimetableProps {
  label: string
  days: ReadonlyArray<{ id: string; label: string }>
  periods: ReadonlyArray<{ id: string; label: string; time?: string; note?: string }>
  cells: readonly WeekTimetableCell[]
  supportLabel?: string
  className?: string
}

export function WeekTimetable({ label, days, periods, cells, supportLabel = 'Support', className }: WeekTimetableProps) {
  const at = new Map<string, WeekTimetableCell[]>()
  for (const c of cells) {
    const key = `${c.dayId}|${c.periodId}`
    at.set(key, [...(at.get(key) ?? []), c])
  }
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table aria-label={label} className="w-full min-w-xl border-separate border-spacing-1 text-sm">
        <thead>
          <tr>
            <th scope="col" className="w-28" />
            {days.map((d) => (
              <th key={d.id} scope="col" className="px-1 py-1 text-left text-xs font-semibold text-[rgb(var(--text-secondary))]">
                {d.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p.id}>
              <th scope="row" className="px-1 py-1 text-left align-top">
                <span className="block text-xs font-semibold text-[rgb(var(--text-primary))]">{p.label}</span>
                {p.time && <span className="block text-2xs tabular-nums text-[rgb(var(--text-tertiary))]">{p.time}</span>}
                {p.note && <span className="block text-2xs text-[rgb(var(--text-tertiary))]">{p.note}</span>}
              </th>
              {days.map((d) => {
                const here = at.get(`${d.id}|${p.id}`) ?? []
                return (
                  <td key={d.id} className={cn('rounded-lg px-1.5 py-1 align-top', here.length ? 'bg-[rgb(var(--tint-soft))]' : 'bg-[rgb(var(--background-tertiary)/0.5)]')}>
                    {here.map((c, i) => (
                      <span key={i} className="block">
                        <span className="block truncate text-xs font-semibold text-[rgb(var(--text-primary))]">{c.title}</span>
                        {(c.subtitle || c.support) && (
                          <span className="block truncate text-2xs text-[rgb(var(--text-secondary))]">
                            {[c.subtitle, c.support ? supportLabel : null].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </span>
                    ))}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** One classroom's place in the week: its meetings by weekday (0 = Sunday) and class period. */
export interface WeekClassroom {
  title: string
  subtitle?: string
  support?: boolean
  meetings: ReadonlyArray<{ dayOfWeek: number; classPeriodId: string }>
}

/**
 * The grid's rows and cells from classrooms' meetings and the school's class
 * periods: only the periods something meets in, in the school's order, with
 * their times, and the period's set (the shift) when the week crosses more
 * than one. Days are the school week. A meeting in a period the school no
 * longer has is left out.
 */
export function weekFromMeetings(
  classrooms: readonly WeekClassroom[],
  periods: ReadonlyArray<{ periodId: string; classPeriodName: string; startTime?: string; endTime?: string; sortOrder?: number; periodSet?: string | null }>,
  schoolDays: readonly number[],
  dayLabel: (weekday: number) => string,
  clock: (time: string) => string = (t) => t,
): Pick<WeekTimetableProps, 'days' | 'periods' | 'cells'> {
  const known = new Map(periods.map((p) => [p.periodId, p]))
  const days = [...schoolDays].sort((a, b) => a - b)
  const cells: WeekTimetableCell[] = []
  const used = new Set<string>()
  for (const c of classrooms) {
    for (const m of c.meetings) {
      if (!known.has(m.classPeriodId) || !days.includes(m.dayOfWeek)) continue
      used.add(m.classPeriodId)
      cells.push({ dayId: String(m.dayOfWeek), periodId: m.classPeriodId, title: c.title, subtitle: c.subtitle, support: c.support })
    }
  }
  const sets = new Set([...used].map((id) => known.get(id)!.periodSet?.trim()).filter(Boolean))
  const rows = [...used]
    .map((id) => known.get(id)!)
    .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? '') || (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((p) => ({ id: p.periodId, label: p.classPeriodName, time: p.startTime && p.endTime ? `${clock(p.startTime)}–${clock(p.endTime)}` : undefined, note: sets.size > 1 ? p.periodSet?.trim() || undefined : undefined }))
  return { days: days.map((d) => ({ id: String(d), label: dayLabel(d) })), periods: rows, cells }
}
