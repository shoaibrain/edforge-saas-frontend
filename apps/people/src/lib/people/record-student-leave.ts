/** Leave the school records for a student a family asked about in person or by phone, as data. */
import { STUDENT_LEAVE_MAX_DAYS, type StudentLeaveResponseDto } from '@aibrains/shared-types'
import { daysBetween, weekdayOf } from './leave'

export const RECORD_MAX_DAYS = STUDENT_LEAVE_MAX_DAYS

export function schoolDaysIn(from: string, to: string, schoolDays: readonly number[], closures: ReadonlyMap<string, unknown>): string[] {
  return daysBetween(from, to).filter((d) => schoolDays.includes(weekdayOf(d)) && !closures.has(d))
}

/** A request already asked or approved on any of these days; the server refuses a second one. */
export function overlappingLeave(leaves: readonly StudentLeaveResponseDto[], from: string, to: string): StudentLeaveResponseDto | undefined {
  return leaves.find((l) => (l.status === 'pending' || l.status === 'approved') && l.fromDate <= to && l.toDate >= from)
}
