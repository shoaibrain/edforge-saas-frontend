import { formatSchoolDate, weekdayName } from '@edforge/date-utils'
import type { StudentLeave } from '@edforge/api-client/school-life'
import type { StatusWordTone } from '@edforge/ui'

type T = (key: string, options?: Record<string, unknown>) => string

/** The status a family reads: a word always, colour only by role (C-1, C-3). */
export function leaveStatusWord(leave: Pick<StudentLeave, 'status'>, t: T): { tone: StatusWordTone; label: string } {
  switch (leave.status) {
    case 'pending':
      return { tone: 'warning', label: t('leave.status.pending') }
    case 'approved':
      return { tone: 'success', label: t('leave.status.approved') }
    case 'rejected':
      return { tone: 'neutral', label: t('leave.status.rejected') }
    default:
      return { tone: 'neutral', label: t('leave.status.cancelled') }
  }
}

/** "Friday 10 Poush": the weekday and the day in the school's calendar, no year. */
export function shortDay(iso: string, language: string): string {
  return `${weekdayName(new Date(`${iso}T00:00:00Z`).getUTCDay(), language)} ${formatSchoolDate(iso, 'monthDay', { language })}`
}

const adShort = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

/**
 * The asked days the way the frame says them: "Thursday 9 to Sunday 12 Poush",
 * the month once when both ends share it, and (Bikram Sambat schools) the
 * Gregorian days after it, "Dec 24–27".
 */
export function leaveRangeWords(from: string, to: string, opts: { bs: boolean; language: string; join: (from: string, to: string) => string }): { primary: string; secondary: string | null } {
  const { bs, language } = opts
  const weekday = (iso: string) => weekdayName(new Date(`${iso}T00:00:00Z`).getUTCDay(), language)
  const md = (iso: string) => formatSchoolDate(iso, 'monthDay', { language })
  const monthWord = (text: string) => text.split(' ').filter((w) => !/^[\d०-९]+$/.test(w)).join(' ')
  const dayWord = (text: string) => text.split(' ').filter((w) => /^[\d०-९]+$/.test(w)).join(' ')
  const a = md(from)
  const b = md(to)
  const primary = from === to ? `${weekday(from)} ${a}` : opts.join(`${weekday(from)} ${monthWord(a) === monthWord(b) ? dayWord(a) : a}`, `${weekday(to)} ${b}`)
  if (!bs) return { primary, secondary: null }
  const am = adShort(from, { month: 'short' })
  const bm = adShort(to, { month: 'short' })
  const ad = (iso: string) => adShort(iso, { day: 'numeric' })
  const secondary = from === to ? `${am} ${ad(from)}` : am === bm ? `${am} ${ad(from)}–${ad(to)}` : `${am} ${ad(from)}–${bm} ${ad(to)}`
  return { primary, secondary }
}

/** "1–3 Poush", "7 Poush", "30 Poush–2 Magh": a leave's days, short, in the school's calendar. */
export function shortSpan(from: string, to: string, language: string): string {
  const a = formatSchoolDate(from, 'monthDay', { language })
  if (from === to) return a
  const b = formatSchoolDate(to, 'monthDay', { language })
  const num = (text: string) => text.split(' ').find((w) => /^[\d०-९]+$/.test(w)) ?? ''
  const month = (text: string) => text.split(' ').filter((w) => !/^[\d०-९]+$/.test(w)).join(' ')
  if (month(a) !== month(b)) return `${a}–${b}`
  return /^[\d०-९]/.test(a) ? `${num(a)}–${num(b)} ${month(a)}` : `${month(a)} ${num(a)}–${num(b)}`
}
