/**
 * Where the page's reads will come from: the calendar foundation's app-level
 * engine in components/calendar (its next PR). Same names and shapes as agreed
 * with that lane; until it lands every read stays loading, and no role is
 * served the page (roles.ts), so nothing here is ever shown as data.
 */
import { createKindRegistry, type BellPeriod, type CalendarRange, type CalendarRead, type LayerId, type OwnPeriod } from '@edforge/ui'

interface Read {
  isLoading: boolean
  isError: boolean
  retry: () => void
}

const WAITING: Read = { isLoading: true, isError: false, retry: () => {} }

export const calendarKinds = createKindRegistry()

export function useCalendarRead(_range: CalendarRange, _options: { hidden: ReadonlySet<LayerId>; find: string }): Read & { read: CalendarRead | undefined } {
  return { ...WAITING, read: undefined }
}

export function useSchoolBell(_date: string): Read & { bell: readonly BellPeriod[] } {
  return { ...WAITING, bell: [] }
}

export function useOwnPeriods(_range: CalendarRange): Read & { periods: readonly OwnPeriod[] } {
  return { ...WAITING, periods: [] }
}

export function useSchoolTerm(_date: string): Read & { term: { name: string; start: string; end: string; week: number } | null } {
  return { ...WAITING, term: null }
}

export function useSchoolWeek(): Read & { days: readonly number[] } {
  return { ...WAITING, days: [] }
}
