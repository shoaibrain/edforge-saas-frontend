/** Pure helpers for the roll call's ⋯ control and its counts line (P-5, R4-1). */
import { LOCK_ALLOWED, type RollCounts, type RollStatus } from '../../../../../lib/progress-steps'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** "22 present (1 remote) · 2 absent · 1 late · 1 excused", the same line on every width. */
export function rollSummary(counts: RollCounts, t: Translate, n: (value: number) => string): string {
  return [
    counts.remote > 0
      ? t('p5.roll.count.presentRemote', { value: n(counts.present), remote: n(counts.remote) })
      : t('attendance.phone.count.present', { count: counts.present, value: n(counts.present) }),
    t('attendance.phone.count.absent', { count: counts.absent, value: n(counts.absent) }),
    t('attendance.phone.count.late', { count: counts.tardy, value: n(counts.tardy) }),
    ...(counts.excused > 0 ? [t('p5.roll.count.excused', { value: n(counts.excused) })] : []),
    ...(counts.other > 0 ? [t('attendance.phone.count.other', { count: counts.other, value: n(counts.other) })] : []),
    ...(counts.unmarked > 0 ? [t('attendance.phone.count.unmarked', { count: counts.unmarked, value: n(counts.unmarked) })] : []),
    ...(counts.elsewhere > 0 ? [t('attendance.phone.count.elsewhere', { count: counts.elsewhere, value: n(counts.elsewhere) })] : []),
  ].join(' · ')
}

/** The title of the ⋯ menu or sheet: "Lasata Shakya · Roll 8". */
export function rollMoreTitle(name: string, roll: string | number | null | undefined, t: Translate): string {
  return roll ? t('p5.roll.more.title', { name, roll }) : name
}

/** The next mark when a ⋯ status is chosen: choosing the one already on goes back to present. */
export function moreChoice(current: RollStatus | null, chosen: RollStatus): RollStatus {
  return current === chosen ? 'present' : chosen
}

export function moreAllowed(status: RollStatus, locked: boolean): boolean {
  return !locked || LOCK_ALLOWED.includes(status)
}

/** Search shows only above this many students (P-5 board 5): a full classroom never needs it. */
export const ROLL_SEARCH_ABOVE = 30
