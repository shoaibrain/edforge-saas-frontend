/** The words and times FreshLine and WaitingNote show, without React. */
import { localDigits } from '@edforge/date-utils'
import type { WaitingSaveReason } from '@edforge/config/waiting-saves'

export type FreshTime = Date | string | number | null | undefined

export const JUST_NOW_MS = 60_000

function toMs(value: FreshTime): number | null {
  if (value == null || value === '') return null
  const ms = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

/** The time the line shows: `asOf`, or the newest row when that is later (TD-5). Null when neither is known. */
export function freshTime(asOf: FreshTime, newest?: FreshTime | readonly FreshTime[]): number | null {
  const rows = Array.isArray(newest) ? newest : [newest as FreshTime]
  const times = [asOf, ...rows].map(toMs).filter((ms): ms is number => ms !== null)
  return times.length > 0 ? Math.max(...times) : null
}

export type T = (key: string, options?: Record<string, unknown>) => string

/** The words for why a save was parked, by the kind of refusal: our words, never the server's message. */
export function parkedReasonText(reason: WaitingSaveReason | undefined, t: T, language?: string): string {
  const code = reason?.code
  if (code === 'IDEMPOTENCY_CONFLICT') return t('fresh.why.changed', { defaultValue: 'it changed after it was first sent' })
  if (code === 'ATTENDANCE_VERSION_CONFLICT') return t('fresh.why.versionChanged', { defaultValue: 'someone changed it after you opened it' })
  if (code === 'SECTION_CLOSED' || code === 'SECTION_DELETED') return t('fresh.why.closed', { defaultValue: 'the class is closed' })
  if (code === 'ATTENDANCE_STUDENT_NOT_ON_ROSTER') return t('fresh.why.notOnRoster', { defaultValue: "a student wasn't in this class that day" })
  if (reason?.status === 403) return t('fresh.why.notAllowed', { defaultValue: 'you can no longer save this' })
  if (reason?.status === 404 || code === 'SECTION_NOT_FOUND') return t('fresh.why.gone', { defaultValue: "it's no longer there" })
  if (reason?.rows && reason.rows.length > 0) {
    const count = reason.rows.length
    return t('fresh.why.rows', { count, n: localDigits(count, language), defaultValue: '{{n}} rows were not accepted' })
  }
  return t('fresh.why.refused', { defaultValue: 'the school’s server did not accept it' })
}

