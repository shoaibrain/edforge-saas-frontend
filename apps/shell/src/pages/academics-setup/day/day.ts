/**
 * School day, worked out from the reads: today's timeline columns (one per
 * shift), the hand-over overlap, what is on right now, the shift cards and
 * the special days. Pure, so it is tested from fixtures.
 */
import { toMinutes, type BellBlock, type BellTone } from '@edforge/ui'
import type { BellScheduleResponseDto, ScheduleDayType, ShiftBellDto, ShiftProfileResponseDto } from '@edforge/types/scheduling'
import { bellHours, bellInEffect, shiftsFromBells } from '@/lib/scheduling/shifts'

export type DayKind = 'normal' | 'exam' | 'half'

export const DAY_KINDS: readonly DayKind[] = ['normal', 'exam', 'half']

const KIND_DAY_TYPE: Record<DayKind, ScheduleDayType> = { normal: 'regular', exam: 'testing', half: 'half_day' }

export interface DayColumn {
  id: string
  name: string | null
  /** The grades this column's bell lists; null for every other grade (or the whole school). */
  gradeLevels: string[] | null
  blocks: BellBlock[]
  start: string
  end: string
  tone: BellTone
  /** A school-wide fallback bell, not a shift anyone runs. Hidden unless a grade needs it. */
  fallback?: boolean
}

/** A school-wide fallback is only real when a grade has no graded bell. Covered grades must not see it. */
export function fallbackNeeded(graded: readonly { gradeLevels: readonly string[] }[], enabled: readonly string[]): boolean {
  if (graded.length === 0 || enabled.length === 0) return true
  const covered = new Set(graded.flatMap((g) => g.gradeLevels))
  return enabled.some((code) => !covered.has(code))
}

const dayTypeOf = (b: BellScheduleResponseDto): ScheduleDayType => b.dayType ?? 'regular'

function column(id: string, name: string | null, gradeLevels: string[] | null, blocks: BellBlock[], fallback = false): DayColumn | null {
  if (blocks.length === 0) return null
  const sorted = [...blocks].sort((a, b) => a.startTime.localeCompare(b.startTime))
  const end = sorted.reduce((e, b) => (b.endTime > e ? b.endTime : e), sorted[0]!.endTime)
  const out: DayColumn = { id, name, gradeLevels, blocks: sorted, start: sorted[0]!.startTime, end, tone: 'academics' }
  if (fallback) out.fallback = true
  return out
}

/** Earliest first; with more than one column the one that starts first alone is the morning shift. */
function withTones(columns: (DayColumn | null)[]): DayColumn[] {
  const list = columns.filter((c): c is DayColumn => !!c).sort((a, b) => a.start.localeCompare(b.start))
  if (list.length < 2) return list
  const firstAlone = list[0]!.start !== list[1]!.start
  return list.map((c, i) => ({ ...c, tone: firstAlone && i === 0 ? 'morning' : 'day' }))
}

const profileBlocks = (bell: ShiftBellDto, key: string): BellBlock[] =>
  bell.periods.map((p, i) => ({ id: `${key}-${p.order ?? i}`, name: p.name, startTime: p.startTime, endTime: p.endTime, periodType: p.periodType, isAcademic: p.isAcademic }))

/** Today from the shift profile: a column per graded bell, plus the fallback only when a grade still needs it. */
export function columnsFromProfile(profile: ShiftProfileResponseDto | null | undefined, enabled: readonly string[] = [], defaultId?: string | null): DayColumn[] {
  if (!profile) return []
  const graded = profile.gradeBells ?? []
  const cols = graded.map((g, i) => column(g.bell.bellScheduleId ?? `graded-${i}`, g.bell.name, g.gradeLevels, profileBlocks(g.bell, `g${i}`)))
  const bell = profile.bell
  if (bell && fallbackNeeded(graded, enabled)) {
    cols.push(column(bell.bellScheduleId ?? 'class-periods', bell.name ?? profile.bellScheduleName ?? null, null, profileBlocks(bell, 'school'), !!defaultId && bell.bellScheduleId === defaultId))
  }
  return withTones(cols)
}

const listBlocks = (b: BellScheduleResponseDto): BellBlock[] =>
  (b.classPeriods ?? []).map((p, i) => ({
    id: `${b.bellScheduleId}-${i}`,
    name: p.classPeriodName,
    startTime: p.startTime,
    endTime: p.endTime,
    periodType: p.periodType,
    isAcademic: p.isAcademic,
  }))

/** A preview from the bell list: the bells of one day type in effect on the date. */
export function columnsFromBells(bells: readonly BellScheduleResponseDto[], kind: DayKind, date: string, enabled: readonly string[] = []): DayColumn[] {
  const live = bells.filter((b) => dayTypeOf(b) === KIND_DAY_TYPE[kind] && bellInEffect(b, date))
  const graded = live.filter((b) => (b.gradeLevels?.length ?? 0) > 0)
  const covered = new Set(graded.flatMap((b) => b.gradeLevels ?? []))
  const needsFallback = enabled.length === 0 || enabled.some((code) => !covered.has(code))
  const ungraded = live.filter((b) => (b.gradeLevels?.length ?? 0) === 0 && (!b.isDefault || needsFallback))
  const cols = [
    ...graded.map((b) => column(b.bellScheduleId, b.bellScheduleName, b.gradeLevels!, listBlocks(b))),
    ...ungraded.map((b) => column(b.bellScheduleId, b.bellScheduleName, null, listBlocks(b), !!b.isDefault)),
  ]
  return withTones(cols)
}

/** Which segment today is. */
export function kindOf(profile: ShiftProfileResponseDto | null | undefined): DayKind {
  const type = profile?.bell?.dayType
  if (type === 'testing' || (!type && profile?.classification === 'exam_day')) return 'exam'
  if (type === 'half_day') return 'half'
  return 'normal'
}

/** Kinds with no bell in the list, so their segment is off. Normal is on whenever today has a bell. */
export function missingKinds(bells: readonly BellScheduleResponseDto[], date: string, todayKind: DayKind, todayHasBell: boolean): Set<DayKind> {
  const has = (kind: DayKind) => (todayHasBell && kind === todayKind) || bells.some((b) => dayTypeOf(b) === KIND_DAY_TYPE[kind] && bellInEffect(b, date))
  return new Set(DAY_KINDS.filter((k) => !has(k)))
}

/** Both real shifts are in: the later one has started before the earlier one ends. A school-wide fallback is never part of this band. */
export function overlapOf(columns: readonly DayColumn[]): { start: string; end: string } | null {
  const shifts = columns.filter((c) => c.gradeLevels !== null)
  if (shifts.length !== 2) return null
  const [a, b] = shifts as [DayColumn, DayColumn]
  return b.start < a.end ? { start: b.start, end: b.end < a.end ? b.end : a.end } : null
}

export function span(columns: readonly Pick<DayColumn, 'start' | 'end'>[]): { start: string; end: string } | null {
  if (columns.length === 0) return null
  return {
    start: columns.reduce((s, c) => (c.start < s ? c.start : s), columns[0]!.start),
    end: columns.reduce((e, c) => (c.end > e ? c.end : e), columns[0]!.end),
  }
}

export type RightNow =
  /** `arrivals`: each shift's first bell, earliest first, when the day has more than one. */
  | { kind: 'before'; start: string; arrivals: DayColumn[] }
  | { kind: 'after' }
  | { kind: 'in'; now: { column: DayColumn; block: BellBlock | null; endsIn: number }[]; next: DayColumn | null }

export function rightNow(columns: readonly DayColumn[], now: string): RightNow | null {
  const whole = span(columns)
  if (!whole) return null
  if (now < whole.start) return { kind: 'before', start: whole.start, arrivals: columns.length > 1 ? [...columns].sort((a, b) => a.start.localeCompare(b.start)) : [] }
  if (now >= whole.end) return { kind: 'after' }
  const at = toMinutes(now)
  const open = columns
    .filter((c) => now >= c.start && now < c.end)
    .map((column) => {
      const block = column.blocks.find((b) => now >= b.startTime && now < b.endTime) ?? null
      const until = block ? block.endTime : (column.blocks.find((b) => b.startTime > now)?.startTime ?? column.end)
      return { column, block, endsIn: toMinutes(until) - at }
    })
  return { kind: 'in', now: open, next: columns.find((c) => c.start > now) ?? null }
}

export interface ShiftCard {
  bell: BellScheduleResponseDto
  /** A bell that lists grades is a shift; one that lists none is school-wide. */
  graded: boolean
  /** Only one card carries the Default badge. */
  isDefault: boolean
  start: string | null
  end: string | null
  tone: 'morning' | 'day'
  /** The bell's first day, when that is after today. */
  startsOn: string | null
}

const notEnded = (b: BellScheduleResponseDto, date: string) => b.isActive !== false && (!b.endDate || b.endDate.slice(0, 10) >= date)

/** The regular-day bells still running or still to come, earliest first. */
export function shiftCards(bells: readonly BellScheduleResponseDto[], date: string): ShiftCard[] {
  const tones = new Map(shiftsFromBells(bells, date).shifts.map((s) => [s.bellScheduleId, s.tone]))
  const list = bells
    .filter((b) => dayTypeOf(b) === 'regular' && notEnded(b, date))
    .map((bell) => ({ bell, ...bellHours(bell) }))
    .sort((a, b) => (a.start ?? '99').localeCompare(b.start ?? '99'))
  const defaultId = list.find((c) => c.bell.isDefault && bellInEffect(c.bell, date))?.bell.bellScheduleId ?? list.find((c) => c.bell.isDefault)?.bell.bellScheduleId
  return list.map(({ bell, start, end }) => {
    const from = bell.effectiveDate?.slice(0, 10)
    return {
      bell,
      graded: (bell.gradeLevels?.length ?? 0) > 0,
      isDefault: bell.bellScheduleId === defaultId,
      start,
      end,
      tone: tones.get(bell.bellScheduleId) ?? 'day',
      startsOn: from && from > date ? from : null,
    }
  })
}

/** Exam days, half days and other special bells still running or to come. */
export function specialDays(bells: readonly BellScheduleResponseDto[], date: string): BellScheduleResponseDto[] {
  return bells.filter((b) => dayTypeOf(b) !== 'regular' && notEnded(b, date))
}

/** "HH:MM" now in the school's zone. */
export function clockIn(timeZone: string | null | undefined, at: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timeZone ?? undefined }).format(at)
  } catch {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  }
}

/** The usual lesson length of the live regular bells on a date, or null when they list no lessons. A tie goes to the shorter length. */
export function usualPeriodMinutes(bells: readonly BellScheduleResponseDto[], date: string): number | null {
  const counts = new Map<number, number>()
  for (const b of bells) {
    if (b.isActive === false || dayTypeOf(b) !== 'regular' || !bellInEffect(b, date)) continue
    for (const p of b.classPeriods ?? []) {
      if (p.isAcademic === false || (p.periodType && p.periodType !== 'instructional')) continue
      const minutes = toMinutes(p.endTime) - toMinutes(p.startTime)
      if (minutes > 0) counts.set(minutes, (counts.get(minutes) ?? 0) + 1)
    }
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  return ranked[0]?.[0] ?? null
}
