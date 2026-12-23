export interface BellWeekDay {
  /** ISO day. */
  date: string
  /** "Wed". */
  short: string
  /** "10". */
  number: string
  /** "Wednesday". */
  weekday: string
  /** "Wednesday, February 10". */
  label: string
  /** Outside the school's week: a narrow gray column. */
  off?: boolean
}

export interface OwnPeriod {
  id: string
  date: string
  /** Minutes from midnight. */
  start: number
  end: number
  /** "10 A". */
  title: string
  /** "Room 208". */
  where: string
  /** What a screen reader says: "Math, Grade 10 A, 9:30 AM to 10:15 AM, Room 208". */
  label: string
}

export interface WeekWords {
  week: string
  allDay: string
  /** The same inside a spoken sentence: "Wednesday, all day, Covered". */
  allDaySpoken: string
  beforeSchool: string
  afterSchool: string
  /** "9:30 AM to 10:15 AM", "Wednesday to Friday". */
  span: (from: string, to: string) => string
  /** "2 more: Fire drill, Assembly". */
  more: (count: number, titles: string) => string
}

export const WEEK_WORDS: WeekWords = {
  week: 'Week',
  allDay: 'All day',
  allDaySpoken: 'all day',
  beforeSchool: 'Before school',
  afterSchool: 'After school',
  span: (from, to) => `${from} to ${to}`,
  more: (count, titles) => `${count} more: ${titles}`,
}
