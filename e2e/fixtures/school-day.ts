/**
 * The mocked school's calendar day. The app reads "today" as the school's day
 * (schoolToday / useSchoolDate) in the workspace time zone the shell mock
 * serves (network.ts: Asia/Kathmandu, UTC+5:45), not the UTC day: from 18:15
 * UTC the school is already on tomorrow. Fixtures that place data around
 * today date it with this so the mocks and the page agree at any hour.
 */
export const SCHOOL_TIME_ZONE = 'Asia/Kathmandu'

const DAY = 86_400_000
const FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

/** The school's day `offsetDays` from now, as YYYY-MM-DD. */
export function schoolDay(offsetDays = 0): string {
  return FORMAT.format(new Date(Date.now() + offsetDays * DAY))
}
