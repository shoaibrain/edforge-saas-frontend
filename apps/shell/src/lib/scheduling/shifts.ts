/**
 * The school's shifts by grade, from the bell list rather than today's shift
 * profile, so a weekend or a holiday still shows each grade's shift. A shift
 * is an active regular-day bell in effect on the date that lists grades;
 * every grade no shift lists follows the default bell.
 */
import { useMemo } from 'react'
import { schoolToday } from '@edforge/date-utils'
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { useSettings } from '@/lib/shell-context'

export type ShiftTone = 'morning' | 'day'

export interface GradeShift {
  bellScheduleId: string
  name: string
  start: string | null
  end: string | null
  /** `morning` for the one shift that starts before every other. */
  tone: ShiftTone
  isDefault: boolean
}

export interface ShiftsByGrade {
  shifts: GradeShift[]
  byGrade: Map<string, GradeShift>
  /** The default bell: every grade no shift lists. */
  rest: GradeShift | null
}

const NONE: ShiftsByGrade = { shifts: [], byGrade: new Map(), rest: null }

export const bellInEffect = (b: BellScheduleResponseDto, date: string): boolean =>
  b.isActive !== false && (!b.effectiveDate || b.effectiveDate.slice(0, 10) <= date) && (!b.endDate || b.endDate.slice(0, 10) >= date)

export function bellHours(b: BellScheduleResponseDto): { start: string | null; end: string | null } {
  const periods = [...(b.classPeriods ?? [])].sort((x, y) => x.startTime.localeCompare(y.startTime))
  const lastEnd = periods.reduce<string | null>((end, p) => (end && end > p.endTime ? end : p.endTime), null)
  return { start: b.startTime ?? periods[0]?.startTime ?? null, end: b.endTime ?? lastEnd }
}

export function shiftsFromBells(bells: readonly BellScheduleResponseDto[], date: string): ShiftsByGrade {
  const live = bells.filter((b) => (b.dayType ?? 'regular') === 'regular' && bellInEffect(b, date))
  const graded = live.filter((b) => !b.isDefault && (b.gradeLevels?.length ?? 0) > 0)
  if (graded.length === 0) return NONE
  const fallback = live.find((b) => b.isDefault) ?? null
  const toShift = (b: BellScheduleResponseDto): GradeShift => ({
    bellScheduleId: b.bellScheduleId,
    name: b.bellScheduleName,
    ...bellHours(b),
    tone: 'day',
    isDefault: !!b.isDefault,
  })
  const shifts = [...graded].sort((a, b) => (bellHours(a).start ?? '').localeCompare(bellHours(b).start ?? '')).map(toShift)
  const rest = fallback ? toShift(fallback) : null
  const all = rest ? [...shifts, rest] : shifts
  const starts = all.map((s) => s.start).filter((s): s is string => !!s)
  const earliest = starts.length > 1 ? [...starts].sort()[0] : undefined
  if (earliest && starts.filter((s) => s === earliest).length === 1) all.find((s) => s.start === earliest)!.tone = 'morning'
  const byGrade = new Map<string, GradeShift>()
  for (const shift of shifts) {
    for (const code of graded.find((b) => b.bellScheduleId === shift.bellScheduleId)!.gradeLevels!) byGrade.set(code, shift)
  }
  return { shifts: all, byGrade, rest }
}

export function useShiftsByGrade(schoolId: string) {
  const today = schoolToday(useSettings().timezone)
  const bells = useBellSchedules(schoolId)
  const data = useMemo(() => shiftsFromBells(bells.data?.items ?? [], today), [bells.data, today])
  return { data, isLoading: bells.isLoading, isError: bells.isError }
}
