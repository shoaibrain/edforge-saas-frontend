import type { QueueFace, QueueMonthDay } from '@edforge/ui'

export const QUEUE_STATES = ['default', 'board', 'no-cover', 'readonly', 'save-error', 'offline', 'approved', 'empty', 'loading', 'error'] as const
export type QueueState = (typeof QUEUE_STATES)[number]

const face = (id: string, name: string): QueueFace => ({ id, name })

export const PEOPLE = {
  angelina: face('s05', 'Angelina Turner'),
  richard: face('s12', 'Richard Brennan'),
  claire: face('s03', 'Claire Greene'),
  ryan: face('s04', 'Ryan Doyle'),
  allison: face('s07', 'Allison Porter'),
  jasmine: face('s24', 'Jasmine Garcia'),
  paige: face('s17', 'Paige Young'),
  grace: face('s11', 'Grace Holloway'),
  priscilla: face('s09', 'Priscilla Nguyen'),
}

export interface Leave {
  who: QueueFace
  /** First and last day in February 2027. */
  from: number
  to: number
  type: string
  waiting?: boolean
  asked?: string
}

/** Alder Ridge School's staff leave on Wed Feb 10, 2027 (people kit LEAVE). */
export const LEAVE: Leave[] = [
  { who: PEOPLE.ryan, from: 10, to: 12, type: 'Training' },
  { who: PEOPLE.allison, from: 10, to: 10, type: 'Sick' },
  { who: PEOPLE.jasmine, from: 10, to: 10, type: 'Personal · morning' },
  { who: PEOPLE.angelina, from: 12, to: 16, type: 'Personal', waiting: true, asked: 'Asked 2 days ago' },
  { who: PEOPLE.richard, from: 17, to: 18, type: 'Annual', waiting: true, asked: 'Asked yesterday' },
  { who: PEOPLE.claire, from: 18, to: 19, type: 'Personal', waiting: true, asked: 'Asked today' },
  { who: PEOPLE.paige, from: 16, to: 17, type: 'Personal' },
  { who: PEOPLE.grace, from: 25, to: 26, type: 'Training' },
  { who: PEOPLE.priscilla, from: 22, to: 26, type: 'Maternity' },
]

const HOLIDAYS: Record<number, string> = { 15: 'Presidents’ Day · closed', 19: 'Staff learning day · closed', 24: 'Conference day · closed' }
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** February 1, 2027 is a Monday. */
const weekday = (day: number) => day % 7

const closed = (day: number) => weekday(day) === 0 || weekday(day) === 6 || Boolean(HOLIDAYS[day])

export function schoolDays(l: Leave): number {
  let n = 0
  for (let d = l.from; d <= l.to; d++) if (!closed(d)) n++
  return n
}

export function span(l: Leave): string {
  return l.from === l.to ? `Feb ${l.from}` : `Feb ${l.from} to ${l.to}`
}

/** The month board: Jan 31 to Mar 6, names on the days they're away, asks outlined. */
export function board(selected: string | null, showWaiting = true): QueueMonthDay[] {
  const days: QueueMonthDay[] = [{ key: '2027-01-31', day: 31, label: 'Sunday, January 31', outside: true }]
  for (let d = 1; d <= 28; d++) {
    const items = closed(d)
      ? undefined
      : LEAVE.filter((l) => d >= l.from && d <= l.to && (showWaiting || !l.waiting)).map((l) => ({
          id: `${l.who.id}-${d}`,
          label: l.who.name.split(' ')[0] + (l.waiting ? ' · asks' : ''),
          asking: l.waiting,
          selected: selected === l.who.id,
        }))
    days.push({
      key: `2027-02-${String(d).padStart(2, '0')}`,
      day: d,
      label: `${WEEKDAY[weekday(d)]}, February ${d}`,
      today: d === 10,
      closed: HOLIDAYS[d] ?? (closed(d) ? 'Closed' : undefined),
      items,
    })
  }
  for (let d = 1; d <= 6; d++) days.push({ key: `2027-03-0${d}`, day: d, label: `March ${d}`, outside: true })
  return days
}

/** The phone's List view: this week, next week, later in February. */
export const WEEKS: { title: string; items: Leave[] }[] = [
  { title: 'This week', items: [LEAVE[0], LEAVE[1], LEAVE[2], LEAVE[3]] },
  { title: 'Next week', items: [LEAVE[6], LEAVE[4], LEAVE[5]] },
  { title: 'Later in February', items: [LEAVE[7], LEAVE[8]] },
]
