/** What a period write sends (S5-05), kept apart from the panel so the rules read on their own. */
import { minutesOf } from '@edforge/date-utils'
import type { ClassPeriodDto } from '@aibrains/shared-types'
import type { SetRowKind } from './sets'

const BREAKS = new Set(['lunch', 'recess', 'passing'])

/**
 * The period type a kind saves as. A break or other row keeps the type it
 * had (lunch stays lunch); one that changes kind takes the plain type of its
 * new kind: instructional, recess, or assembly.
 */
export function periodTypeFor(kind: SetRowKind, was?: string): ClassPeriodDto['periodType'] {
  if (kind === 'class') return 'instructional'
  if (kind === 'break') return was && BREAKS.has(was) ? (was as ClassPeriodDto['periodType']) : 'recess'
  return was && was !== 'instructional' && !BREAKS.has(was) ? (was as ClassPeriodDto['periodType']) : 'assembly'
}

/** A class-period set key's `periodSet`: "Upper" for `set:Upper`, null for the periods with no set. */
export function setLabelOf(key: string): string | null {
  const label = key.replace(/^set:/, '').trim()
  return label || null
}

/** The index in its bell schedule's `classPeriods` of a bell set's row (`<bellScheduleId>:<index>`). */
export function bellRowIndex(rowId: string): number {
  return Number(rowId.slice(rowId.lastIndexOf(':') + 1))
}

/**
 * A bell schedule's periods after one is added (`index` null), replaced, or
 * removed (`period` null), in clock order and numbered from 0, as the PATCH
 * replaces the whole list.
 */
export function bellPeriodsAfter(periods: readonly ClassPeriodDto[], index: number | null, period: ClassPeriodDto | null): ClassPeriodDto[] {
  const kept = periods.filter((_, i) => i !== index)
  const list = period ? [...kept, period] : kept
  return list.sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime)).map((p, i) => ({ ...p, periodNumber: i }))
}
