/**
 * Settings → Activity (/settings/audit): the filters kept in the URL, the
 * school-day range sent as ISO instants, and entries grouped by school day.
 */

import { addIsoDays, formatSchoolDate, isoDateInTimeZone } from '@edforge/date-utils'
import type { PeopleAuditFilters } from '@/hooks/useAudit'
import type { Translate } from '@/lib/users-access'

export type AuditTab = 'people' | 'academics'
export type AuditArea = 'all' | 'people' | 'academics' | 'finance' | 'signins' | 'classes'

const VALID_AREAS = new Set<AuditArea>(['all', 'people', 'academics', 'finance', 'signins', 'classes'])

/** How far back the list reads, in school days counted back from today. */
export const AUDIT_WHEN = ['today', 'week', 'month'] as const
export type AuditWhen = (typeof AUDIT_WHEN)[number]
const WHEN_DAYS: Record<AuditWhen, number> = { today: 0, week: 6, month: 29 }

/** The first school day `when` reads from. */
export function auditSince(when: AuditWhen | undefined, today: string): string | undefined {
  return when ? addIsoDays(today, -WHEN_DAYS[when]) : undefined
}

export interface AuditSearch {
  tab?: AuditTab
  area?: AuditArea
  school?: string
  /** `user:<id>`, `staff:<id>` or `student:<id>`: the person the people audit is about. */
  person?: string
  when?: AuditWhen
}

const PERSON = /^(user|staff|student):(.+)$/

/**
 * Every key is returned, a dropped one as undefined: the router merges the
 * raw URL params under what this returns, so a value left out would still
 * reach the page. The page keeps `school` only when it is one of the schools
 * the viewer may read.
 */
export function validateAuditSearch(raw: Record<string, unknown>): AuditSearch {
  const area = typeof raw.area === 'string' && VALID_AREAS.has(raw.area as AuditArea) ? (raw.area as AuditArea) : undefined
  return {
    tab: raw.tab === 'academics' ? 'academics' : undefined,
    area: area && area !== 'all' ? area : undefined,
    school: typeof raw.school === 'string' && raw.school !== '' ? raw.school : undefined,
    person: typeof raw.person === 'string' && PERSON.test(raw.person) ? raw.person : undefined,
    when: AUDIT_WHEN.find((w) => w === raw.when),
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

/** Merge entries from multiple audit sources newest first by `at`, with deterministic id tie-break. */
export function mergeAuditEntries<T extends { id: string; at: string }>(...lists: ReadonlyArray<readonly T[]>): T[] {
  return lists
    .flat()
    .sort((a, b) => {
      const ta = Date.parse(a.at)
      const tb = Date.parse(b.at)
      const diff = (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta)
      return diff !== 0 ? diff : a.id.localeCompare(b.id)
    })
}
