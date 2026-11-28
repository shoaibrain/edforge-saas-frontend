/**
 * Settings → Activity (/settings/audit): the filters kept in the URL, the
 * school-day range sent as ISO instants, and entries grouped by school day.
 */

import { addIsoDays, formatSchoolDate, isIsoDay, isoDateInTimeZone } from '@edforge/date-utils'
import type { PeopleAuditFilters } from '@/hooks/useAudit'
import type { Translate } from '@/lib/users-access'

export type AuditTab = 'people' | 'academics'

export interface AuditSearch {
  tab?: AuditTab
  school?: string
  /** `user:<id>`, `staff:<id>` or `student:<id>`: the person the people audit is about. */
  person?: string
  /** School days (YYYY-MM-DD), both ends included. */
  from?: string
  to?: string
}

const PERSON = /^(user|staff|student):(.+)$/

/**
 * Every key is returned, a dropped one as undefined: the router merges the
 * raw URL params under what this returns, so a value left out would still
 * reach the page. The page keeps `school` only when it is one of the schools
 * the viewer may read.
 */
export function validateAuditSearch(raw: Record<string, unknown>): AuditSearch {
  return {
    tab: raw.tab === 'academics' ? 'academics' : undefined,
    school: typeof raw.school === 'string' && raw.school !== '' ? raw.school : undefined,
    person: typeof raw.person === 'string' && PERSON.test(raw.person) ? raw.person : undefined,
    from: isIsoDay(raw.from) ? raw.from : undefined,
    to: isIsoDay(raw.to) ? raw.to : undefined,
  }
}

/** The person filter as the people audit's query field. */
export function personFilter(person: string | undefined): Pick<PeopleAuditFilters, 'userId' | 'staffId' | 'studentId'> {
  const match = person ? PERSON.exec(person) : null
  if (!match) return {}
  const [, kind, id] = match
  return kind === 'user' ? { userId: id } : kind === 'staff' ? { staffId: id } : { studentId: id }
}

/** Milliseconds the zone is ahead of UTC at that instant; 0 for an unknown zone. */
function zoneOffset(at: number, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(at))
    const n = (type: string) => Number(parts.find((p) => p.type === type)?.value)
    return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - (at - (at % 1000))
  } catch {
    return 0
  }
}

/** The instant a school day starts in the school's zone (UTC without one). */
export function schoolDayStart(day: string, timeZone?: string | null): Date {
  const midnightUtc = Date.parse(`${day}T00:00:00Z`)
  if (!timeZone) return new Date(midnightUtc)
  const guess = midnightUtc - zoneOffset(midnightUtc, timeZone)
  return new Date(midnightUtc - zoneOffset(guess, timeZone))
}

/** The `from`/`to` instants for a range of school days, the last day included to its final millisecond. */
export function dayRangeInstants(range: { from?: string; to?: string }, timeZone?: string | null): { from?: string; to?: string } {
  return {
    ...(range.from && { from: schoolDayStart(range.from, timeZone).toISOString() }),
    ...(range.to && { to: new Date(schoolDayStart(addIsoDays(range.to, 1), timeZone).getTime() - 1).toISOString() }),
  }
}

// ============================================================================
// DAYS
// ============================================================================

export interface AuditDay<T> {
  /** The school day (YYYY-MM-DD) in the workspace zone; '' when the entry's time cannot be read. */
  day: string
  entries: T[]
}

/** Entries under the school day they happened on, in the order given (newest first from the server). */
export function groupByDay<T extends { at: string }>(entries: readonly T[], timeZone?: string | null): AuditDay<T>[] {
  const days = new Map<string, T[]>()
  for (const entry of entries) {
    const at = new Date(entry.at)
    const day = Number.isNaN(at.getTime()) ? '' : isoDateInTimeZone(timeZone, at)
    const list = days.get(day)
    if (list) list.push(entry)
    else days.set(day, [entry])
  }
  return [...days].map(([day, list]) => ({ day, entries: list }))
}

/** The year part of a medium date ("2083" of "12 Mangsir 2083"), or null when the formats don't nest. */
function yearPart(day: string, language: string): string | null {
  const medium = formatSchoolDate(day, 'medium', { language })
  const short = formatSchoolDate(day, 'monthDay', { language })
  return medium.startsWith(short) ? medium.slice(short.length) : null
}

/**
 * A day heading in the workspace calendar: "Today · 12 Mangsir 2083",
 * "Yesterday · 11 Mangsir", "10 Mangsir"; the year shows when it is not this one.
 */
export function dayHeading(day: string, ctx: { today: string; language: string; t: Translate }): string {
  const { today, language, t } = ctx
  if (!day) return t('audit.activity.unknownDay')
  const medium = formatSchoolDate(day, 'medium', { language })
  if (day === today) return t('audit.activity.today', { date: medium })
  const year = yearPart(day, language)
  const date = year !== null && year === yearPart(today, language) ? formatSchoolDate(day, 'monthDay', { language }) : medium
  return day === addIsoDays(today, -1) ? t('audit.activity.yesterday', { date }) : date
}
