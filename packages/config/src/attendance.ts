/**
 * At risk, the same everywhere it is counted or shown (owner decision Q7): a
 * student whose attendance this term so far (atRiskWindow) is below
 * LOW_ATTENDANCE_THRESHOLD percent.
 *
 * The same line is the school's attendance target: charts draw their target
 * line, meters their target mark and the grade bars their gold below
 * ATTENDANCE_TARGET, so a student under the line is a student at risk.
 * Neither the school configuration nor the attendance policy carries a target
 * yet, so this is the platform's.
 */
export const LOW_ATTENDANCE_THRESHOLD = 90
export const ATTENDANCE_TARGET = LOW_ATTENDANCE_THRESHOLD

/**
 * The days an attendance trend (a chart, a rolling average) covers. Not the
 * at-risk window, except on Home: its low-attendance count still uses these
 * days, because reading the terms there would add a request over the /home
 * budget (S3-01, open with the owner on #844).
 */
export const ATTENDANCE_TREND_DAYS = 30

export interface TermSpan {
  startDate: string
  endDate: string
}

/**
 * The at-risk window, term to date: from the first day of the term holding
 * `today` (ISO dates) to today. Between terms it is the term that ended last,
 * to today; before the first term or with no terms, the year so far. With no
 * term and no year start nothing can be counted honestly, so it is null.
 */
export function atRiskWindow(today: string, terms: readonly TermSpan[] | null | undefined, yearStart?: string | null): { from: string; to: string } | null {
  const begun = (terms ?? []).filter((t) => t.startDate && t.startDate <= today).sort((a, b) => b.startDate.localeCompare(a.startDate))
  const from = begun[0]?.startDate ?? (yearStart && yearStart <= today ? yearStart : null)
  return from ? { from, to: today } : null
}
