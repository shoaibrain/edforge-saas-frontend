/**
 * The gray line on each period with nothing hung on it. A line that speaks for
 * attendance or teachers is said only when every class it covers was checked;
 * otherwise the line says what the timetable holds, or how long a break is.
 */
import { minutesOf } from '../../../../lib/teacher-day'
import type { SpineRow } from './day-spine'
import type { ClassToday, DayClassPeriod, StaffMark } from './leader-items'
import { QUIET_FOLD, quietWords } from './words'

const IN = new Set<StaffMark['status']>(['present', 'late', 'half_day'])

export function quietLines(o: {
  rows: ReadonlyArray<SpineRow & { items: readonly unknown[] }>
  periods: readonly DayClassPeriod[]
  /** Each class's attendance today, where it was read along with who takes it. */
  attendance?: ReadonlyMap<string, ClassToday['attendance']['state']>
  /** False for a class that takes no attendance. */
  expected?: ReadonlyMap<string, boolean | undefined>
  /** The office's marks today, where it has marked anyone and the covers were read. */
  marks?: readonly StaffMark[]
  inSession?: number
  /** Staff known to be away today, where the covers, the office's marks and approved leave were all read. */
  away?: ReadonlySet<string>
  /** Leave waiting for a decision was read. */
  dismissal: boolean
}): Record<string, string> {
  const status = new Map(o.marks?.map((m) => [m.staffId, m.status]))
  const staffed = (list: readonly DayClassPeriod[]) =>
    !!o.marks && list.every((p) => !!p.cover || p.staff.some((s) => s.role === 'primary' && IN.has(status.get(s.staffId)!)))
  // A later period: nobody can be marked in for it yet, so it is enough that no class is without a teacher anyone knows of.
  const assigned = (list: readonly DayClassPeriod[]) =>
    !!o.away && list.every((p) => !!p.cover || p.staff.some((s) => s.role === 'primary' && !o.away!.has(s.staffId)))
  /** The line for a period whose registers are all taken, or nothing: a class with no register is never spoken for. */
  const registers = (list: readonly DayClassPeriod[], period: string) => {
    if (!o.attendance) return undefined
    const due = list.filter((p) => o.expected?.get(p.sectionId) !== false)
    const done = due.every((p) => ['complete', 'empty'].includes(o.attendance!.get(p.sectionId) ?? ''))
    if (due.length === 0 || !done) return undefined
    return due.length === list.length ? quietWords.marked(period) : quietWords.registers(period)
  }
  const starts = (p: DayClassPeriod) => (p.startTime ? minutesOf(p.startTime) : Number.POSITIVE_INFINITY)
  const first = [...o.periods].filter((p) => p.startTime && p.endTime).sort((a, b) => starts(a) - starts(b))[0]
  const lines: Record<string, string> = {}
  for (const r of o.rows) {
    if (r.items.length) continue
    if (r.st === 'end') {
      if (o.dismissal) lines[r.key] = quietWords.dismissal
      continue
    }
    if (r.isBreak) {
      lines[r.key] = quietWords.pause(minutesOf(r.end) - minutesOf(r.start))
      continue
    }
    const ids = new Set(r.key.split('+'))
    const here = o.periods.filter((p) => ids.has(p.classPeriodId))
    const classes = new Set(here.map((p) => p.sectionId)).size
    const taken = first?.periodName && r.st === 'past' && r.periodId === first.classPeriodId ? registers(here, first.periodName) : undefined
    if (taken) lines[r.key] = taken
    else if (r.st === 'now' && classes > 1 && classes === o.inSession && staffed(here)) lines[r.key] = quietWords.taught(classes)
    else if (r.through && here.length && assigned(here)) lines[r.key] = QUIET_FOLD
    else lines[r.key] = quietWords.timetabled(classes)
  }
  return lines
}
