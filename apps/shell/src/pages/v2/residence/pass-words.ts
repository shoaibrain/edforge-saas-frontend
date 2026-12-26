/** How a parent reads a pass: its days and times on the school's clock. */
import type { FamilyResidentialPass } from '@edforge/api-client/hooks'
import { formatSchoolDateRange } from '@edforge/date-utils'

const dayIn = (at: string, timeZone: string | undefined) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at))

export const rangeOf = (pass: FamilyResidentialPass, timeZone: string | undefined) =>
  formatSchoolDateRange(dayIn(pass.expectedOut, timeZone), dayIn(pass.expectedReturn, timeZone), 'monthDay')

export const nightsOf = (pass: FamilyResidentialPass, timeZone: string | undefined) =>
  Math.round((Date.parse(dayIn(pass.expectedReturn, timeZone)) - Date.parse(dayIn(pass.expectedOut, timeZone))) / 86_400_000)

/** "Tuesday, Feb 23, 4 PM". */
export function momentOf(at: string, language: string, timeZone: string | undefined): string {
  const date = new Date(at)
  const minutes = new Intl.DateTimeFormat('en-US', { timeZone, minute: '2-digit' }).format(date)
  return new Intl.DateTimeFormat(language, {
    timeZone, weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', ...(Number(minutes) !== 0 && { minute: '2-digit' }),
  }).format(date).replace(' at ', ', ')
}

/** The server still takes an answer after this; the page must not offer one. */
export const lapsed = (pass: FamilyResidentialPass, now = Date.now()) => Date.parse(pass.expectedOut) <= now

/** The pass a parent is asked to answer now: the student's own ask, still waiting. */
export const waitingPass = (passes: readonly FamilyResidentialPass[] | undefined) =>
  passes?.find((p) => p.status === 'requested' && p.familyAgreement === 'waiting')
