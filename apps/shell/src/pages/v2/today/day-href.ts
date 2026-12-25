import { gregorianToBs } from '@aibrains/shared-types'
import { formatBsDay } from '../../../lib/calendar/search'

/** The calendar opened on one day. Its address holds the day in Bikram Sambat (lib/calendar/search.ts). */
export function dayHref(calendar: string | null, iso: string): string | undefined {
  return calendar ? `${calendar}?view=day&date=${formatBsDay(gregorianToBs(iso))}` : undefined
}
