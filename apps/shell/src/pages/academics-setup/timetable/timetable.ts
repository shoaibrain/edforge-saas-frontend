/**
 * The whole school's day, grouped the way a leader reads it (SET-B11): one
 * block per period in the server's order, the classes that meet in it, and the
 * server's teacher load. A class joins its block by `classPeriodId`, never by
 * a period name, so a renamed period cannot split a block. The teacher load is
 * the server's (covering counted once), not a second client-side count.
 */
import type { TimetablePeriodDto, TeacherLoadDto, ShiftProfileResponseDto } from '@edforge/types/scheduling'

export interface TimetableBlock {
  key: string
  order: number
  name: string
  start: string | null
  end: string | null
  classes: TimetablePeriodDto[]
}

const startOf = (value: string | null) => (value ? value.slice(0, 5) : null)

export function timetableBlocks(periods: readonly TimetablePeriodDto[]): TimetableBlock[] {
  const blocks = new Map<string, TimetableBlock>()

  for (const period of periods) {
    let block = blocks.get(period.classPeriodId)
    if (!block) {
      block = {
        key: period.classPeriodId,
        order: period.order,
        name: period.periodName ?? period.sectionName,
        start: startOf(period.startTime),
        end: startOf(period.endTime),
        classes: [],
      }
      blocks.set(period.classPeriodId, block)
    }
    block.classes.push(period)
  }

  return [...blocks.values()]
    .sort((a, b) => a.order - b.order || (a.start ?? '').localeCompare(b.start ?? ''))
    .map((block) => ({ ...block, classes: [...block.classes].sort((a, b) => a.sectionName.localeCompare(b.sectionName)) }))
}

/** The server's load, the busiest teacher first; a tie is by name, then by id. */
export function teacherLoadRows(load: readonly TeacherLoadDto[]): TeacherLoadDto[] {
  return [...load].sort((a, b) => b.periods - a.periods || (a.name ?? a.staffId).localeCompare(b.name ?? b.staffId))
}

/** Who teaches a class, primary first; an unnamed staff member is left out. */
export function teacherNames(period: Pick<TimetablePeriodDto, 'staff'>): string {
  return [...period.staff]
    .sort((a, b) => (a.role === 'primary' ? -1 : b.role === 'primary' ? 1 : 0))
    .flatMap((s) => (s.name ? [s.name] : []))
    .join(', ')
}

export interface ShiftRow {
  key: string
  shift: string
  grades: string[]
}

/** The shift each grade group follows on the day: a row per graded bell, in the profile's order. */
export function shiftRows(profile: ShiftProfileResponseDto | null | undefined): ShiftRow[] {
  return (profile?.gradeBells ?? []).flatMap((g, i) =>
    g.bell.name && g.gradeLevels.length > 0 ? [{ key: g.bell.bellScheduleId ?? `graded-${i}`, shift: g.bell.name, grades: g.gradeLevels }] : [],
  )
}
