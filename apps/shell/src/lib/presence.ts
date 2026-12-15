/**
 * Human presence wording (edforge#1884 / #1156): turns a timestamp or coarse
 * band into a calm, school-friendly label. Pure and testable without React.
 */
import type { AccountStatus } from '@aibrains/shared-types'
import { formatSchoolTime, schoolDateParts, type SchoolDateParts } from '@edforge/date-utils'

export type PresenceBand = 'today' | 'week' | 'older' | 'never'

export type PresenceKind =
  | 'online'
  | 'minutes'
  | 'hours'
  | 'yesterday'
  | 'weekday'
  | 'older'
  | 'never'
  | 'invited'
  | 'expired'
  | 'coarse'

export interface PresenceResult {
  kind: PresenceKind
  isOnline: boolean
  /** i18n key under `settings:usersAccess.presence.*` (absent for `weekday` and `older` which render `text` / `dateParts`). */
  key?: string
  values?: Record<string, unknown>
  /** Direct display text for `weekday` or fallback. */
  text?: string
  /** BS + AD date parts for `older` dates, rendered via `DateStack`. */
  dateParts?: SchoolDateParts | null
}

export interface PresenceInput {
  lastSeenAt?: string | null
  coarse?: boolean
  band?: PresenceBand
  now?: number
  language?: string
  calendar?: string
  timeZone?: string
  accountStatus?: AccountStatus
  lastInvitedAt?: string
  createdAt?: string
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
export const ONLINE_WINDOW_MS = 3 * MINUTE

function calendarDayKey(ms: number, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone,
    }).format(new Date(ms))
  } catch {
    return new Date(ms).toISOString().slice(0, 10)
  }
}

function weekdayName(ms: number, language: string, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat(language, { weekday: 'long', timeZone }).format(new Date(ms))
  } catch {
    return new Intl.DateTimeFormat('en', { weekday: 'long' }).format(new Date(ms))
  }
}

export function presenceLabel({
  lastSeenAt,
  coarse,
  band,
  now = Date.now(),
  language = 'en',
  calendar,
  timeZone,
  accountStatus,
  lastInvitedAt,
  createdAt,
}: PresenceInput): PresenceResult {
  if (coarse) {
    if (band === 'today') return { kind: 'coarse', isOnline: false, key: 'coarseToday' }
    if (band === 'week') return { kind: 'coarse', isOnline: false, key: 'coarseWeek' }
    return { kind: 'coarse', isOnline: false, key: 'coarseNever' }
  }

  const seenMs = lastSeenAt ? Date.parse(lastSeenAt) : Number.NaN
  if (!Number.isFinite(seenMs)) {
    if (accountStatus === 'expired') {
      return { kind: 'expired', isOnline: false, key: 'expired' }
    }
    if (accountStatus === 'invited') {
      const invMs = Date.parse(lastInvitedAt ?? createdAt ?? '')
      if (Number.isFinite(invMs)) {
        const days = Math.max(0, Math.floor((now - invMs) / DAY))
        return days === 0
          ? { kind: 'invited', isOnline: false, key: 'invitedToday' }
          : { kind: 'invited', isOnline: false, key: 'invitedDays', values: { count: days } }
      }
      return { kind: 'invited', isOnline: false, key: 'invited' }
    }
    return { kind: 'never', isOnline: false, key: 'never' }
  }

  const diff = Math.max(0, now - seenMs)
  if (diff < ONLINE_WINDOW_MS) {
    return { kind: 'online', isOnline: true, key: 'onlineNow' }
  }
  if (diff < HOUR) {
    const mins = Math.max(1, Math.floor(diff / MINUTE))
    return { kind: 'minutes', isOnline: false, key: 'minutesAgo', values: { count: mins } }
  }

  const todayKey = calendarDayKey(now, timeZone)
  const yesterdayKey = calendarDayKey(now - DAY, timeZone)
  const seenKey = calendarDayKey(seenMs, timeZone)

  if (diff < DAY && seenKey === todayKey) {
    const hours = Math.max(1, Math.floor(diff / HOUR))
    return { kind: 'hours', isOnline: false, key: 'hoursAgo', values: { count: hours } }
  }

  if (seenKey === yesterdayKey) {
    const time = formatSchoolTime(lastSeenAt!, { language, timeZone })
    return { kind: 'yesterday', isOnline: false, key: 'yesterday', values: { time } }
  }

  if (diff < 7 * DAY) {
    return { kind: 'weekday', isOnline: false, text: weekdayName(seenMs, language, timeZone) }
  }

  const dateParts = schoolDateParts(lastSeenAt!, 'medium', { secondary: true, language, calendar, timeZone })
  return { kind: 'older', isOnline: false, dateParts }
}

export function isOnlineNow(lastSeenAt?: string | null, now = Date.now()): boolean {
  if (!lastSeenAt) return false
  const ms = Date.parse(lastSeenAt)
  return Number.isFinite(ms) && now - ms < ONLINE_WINDOW_MS && ms - now < MINUTE
}
