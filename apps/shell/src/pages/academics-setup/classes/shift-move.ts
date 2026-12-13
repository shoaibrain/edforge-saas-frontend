/**
 * Moving a grade to another shift. A shift is a regular-day bell that lists
 * grades; a grade in none follows the school default. The move takes the
 * grade off its old bell first (two bells of one day type can't share a
 * grade), then adds it to the new one; when the add is refused the old bell
 * gets the grade back.
 */
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'

export interface ShiftOption {
  bellScheduleId: string
  name: string
  start: string | null
  end: string | null
  /** The school default: every grade no shift lists. */
  isDefault: boolean
  gradeLevels: string[]
}

export interface BellWrite {
  bellScheduleId: string
  gradeLevels: string[]
}

const inEffect = (b: BellScheduleResponseDto, today: string) =>
  b.isActive !== false && b.dayType === 'regular' && (!b.effectiveDate || b.effectiveDate.slice(0, 10) <= today) && (!b.endDate || b.endDate.slice(0, 10) >= today)

/** The shifts a grade can follow today: each graded regular bell, then the default. */
export function shiftOptions(bells: readonly BellScheduleResponseDto[], today: string): ShiftOption[] {
  const live = bells.filter((b) => inEffect(b, today))
  const graded = live.filter((b) => !b.isDefault && (b.gradeLevels?.length ?? 0) > 0)
  const fallback = live.find((b) => b.isDefault)
  const toOption = (b: BellScheduleResponseDto): ShiftOption => ({
    bellScheduleId: b.bellScheduleId,
    name: b.bellScheduleName,
    start: b.startTime ?? b.classPeriods?.[0]?.startTime ?? null,
    end: b.endTime ?? b.classPeriods?.[b.classPeriods.length - 1]?.endTime ?? null,
    isDefault: !!b.isDefault,
    gradeLevels: b.gradeLevels ?? [],
  })
  return [...graded, ...(fallback ? [fallback] : [])].map(toOption)
}

/** The shift a grade follows: the shift that lists it, else the default. */
export function currentShift(options: readonly ShiftOption[], code: string): ShiftOption | undefined {
  return options.find((o) => !o.isDefault && o.gradeLevels.includes(code)) ?? options.find((o) => o.isDefault)
}

/** The writes, in order, that move `code` to `targetId`; none when it is already there. */
export function planShiftMove(options: readonly ShiftOption[], code: string, targetId: string): { remove: BellWrite | null; add: BellWrite | null } {
  const from = options.find((o) => !o.isDefault && o.gradeLevels.includes(code))
  const to = options.find((o) => o.bellScheduleId === targetId)
  if (!to || (from ? from.bellScheduleId === to.bellScheduleId : to.isDefault)) return { remove: null, add: null }
  return {
    remove: from ? { bellScheduleId: from.bellScheduleId, gradeLevels: from.gradeLevels.filter((g) => g !== code) } : null,
    add: to.isDefault ? null : { bellScheduleId: to.bellScheduleId, gradeLevels: [...to.gradeLevels.filter((g) => g !== code), code] },
  }
}

/** Runs a planned move; puts the grade back on its old bell when the add fails, then rethrows. */
export async function runShiftMove(
  plan: ReturnType<typeof planShiftMove>,
  original: readonly ShiftOption[],
  write: (w: BellWrite) => Promise<unknown>,
): Promise<void> {
  if (plan.remove) await write(plan.remove)
  if (!plan.add) return
  try {
    await write(plan.add)
  } catch (err) {
    if (plan.remove) {
      const before = original.find((o) => o.bellScheduleId === plan.remove!.bellScheduleId)
      if (before) await write({ bellScheduleId: before.bellScheduleId, gradeLevels: before.gradeLevels }).catch(() => undefined)
    }
    throw err
  }
}
