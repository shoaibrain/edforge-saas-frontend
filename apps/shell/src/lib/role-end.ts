import { schoolDayOf } from '@edforge/date-utils'

/** A chosen day as it is sent: the end of that day, written in UTC. */
export const endOfDay = (day: string) => `${day}T23:59:59.000Z`

const AS_SENT = /^(\d{4}-\d{2}-\d{2})T23:59:59(\.\d{1,3})?Z$/

/** The last day a stored end stands for: the day as sent, or else the day on the school's clock. */
export const lastDayOf = (end: string | undefined, timeZone: string | undefined): string =>
  end ? (AS_SENT.exec(end)?.[1] ?? schoolDayOf(end, timeZone) ?? '') : ''
