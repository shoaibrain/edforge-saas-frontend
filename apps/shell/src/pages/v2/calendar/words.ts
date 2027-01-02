/** What the page says around the views; each view keeps its own words. */
import type { V2Role } from '../../../config/nav-v2'

export const WORDS = {
  title: 'Calendar',
  view: 'View',
  goTo: 'Go to a date',
  views: { day: 'Day', week: 'Week', month: 'Month', term: 'Term', year: 'Year' },
  addRoom: 'Add event',
  yours: 'Yours',
  wholeSchool: 'Whole school',
  weekOfTerm: (week: number, term: string) => `Week ${week} of ${small(term)}`,
  run: (from: string, to: string) => `${from} to ${to}`,
  from: (day: string, today: boolean) => (today ? `From today, ${day}` : `From ${day}`),
  week: (day: string) => `Week of ${day}`,
  onTheBell: (day: string) => `${day} on the bell`,
  everyClass: (day: string) => `${day}, every class in every period`,
  findOnDay: 'Find a class, teacher or room',
  comingUp: 'Coming up',
  nothing: (day: string) => (day === 'Today' ? 'Nothing on today.' : `Nothing on ${day}.`),
  noSchool: 'No school',
  showDay: 'Show the day',
  findCover: 'Find a cover',
  remind: (classes: number) => (classes === 1 ? 'Remind the teacher' : 'Remind the teachers'),
  reminded: 'Reminded',
  notReminded: 'Couldn’t send the reminder.',
  takeAttendance: 'Take attendance',
  tryAgain: 'Try again',
  offline: (time: string) => `No internet. Showing what was here at ${time}. Some things won’t load or save until you’re back online.`,
  holidays: (year: string) => `Check the ${year} holidays`,
  publicList: 'the federal list',
  restOfYear: (from: string, to: string) => `And the rest of the year, from ${from} to ${to}`,
  teacher: 'Teacher',
  noTeacher: 'No one yet',
  room: 'Room',
  attendance: 'Attendance',
  marked: 'Marked',
  notMarked: 'Not marked',
  now: 'Now',
  lessonTime: (from: string, to: string, period: string) => `${from} to ${to}${period && ` · ${period}`}`,
  beforeSchool: 'Before school',
  afterSchool: 'After school',
} as const

/** "winter term" inside a sentence. */
function small(name: string): string {
  return name.charAt(0).toLocaleLowerCase('en-US') + name.slice(1)
}

/** Whose calendar it is; a parent's names the children. */
export function showing(role: V2Role, children: readonly string[]): { name: string; narrowed: boolean } {
  switch (role) {
    case 'admin':
    case 'principal':
    case 'vice-principal':
      return { name: WORDS.wholeSchool, narrowed: false }
    case 'nurse':
      return { name: 'Health room', narrowed: true }
    case 'accountant':
      return { name: 'Fee dates', narrowed: true }
    case 'parent':
      return { name: children.length ? `${children.slice(0, -1).join(', ')}${children.length > 1 ? ' and ' : ''}${children[children.length - 1]}` : WORDS.yours, narrowed: true }
    default:
      return { name: WORDS.yours, narrowed: true }
  }
}
