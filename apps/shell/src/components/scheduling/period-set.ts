import type { ClassPeriodResponseDto } from '@aibrains/shared-types'

/** `undefined` matches every period; `null` only those in no set; a name only that set's, trimmed. */
export function inPeriodSet(period: Pick<ClassPeriodResponseDto, 'periodSet'>, periodSet: string | null | undefined): boolean {
  if (periodSet === undefined) return true
  const own = period.periodSet?.trim() || null
  return own === (periodSet?.trim() || null)
}
