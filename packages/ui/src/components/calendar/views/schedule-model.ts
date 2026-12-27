export interface ScheduleWords {
  allDay: string
  beforeSchool: string
  afterSchool: string
  /** "7 items". */
  count: (n: number) => string
  /** A closed day's row and the note in its heading. */
  closed: string
  closedNote: string
  /** On an item only the organization can move. */
  fromOrganization: string
  /** Phone week: the strip, and what the next day holds. */
  thisWeek: string
  next: (day: string, count: number, first?: string) => string
  see: (day: string) => string
}

export const SCHEDULE_WORDS: ScheduleWords = {
  allDay: 'All day',
  beforeSchool: 'Before school',
  afterSchool: 'After school',
  count: (n) => (n === 1 ? '1 item' : `${n} items`),
  closed: 'No school',
  closedNote: 'no school',
  fromOrganization: 'Set by the organization',
  thisWeek: 'This week',
  next: (day, count, first) => {
    if (count === 0) return day === 'Tomorrow' ? 'Nothing tomorrow' : `Nothing on ${day}`
    return count === 1 ? `${day}: 1 item, ${first}` : `${day}: ${count} items, ${first} first`
  },
  see: (day) => `See ${day}`,
}
