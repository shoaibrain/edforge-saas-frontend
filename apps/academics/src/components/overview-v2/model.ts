/**
 * What the leader's Academics overview says (design academics/overview): the
 * headline, the line from today to the exams, what needs someone and what waits.
 */
export interface ExamWindow {
  name: string
  start: string
  end: string
}

export interface MissingClass {
  key: string
  name: string
}

/** How close an exam must be for the page to lead with it. */
const EXAM_SOON_DAYS = 14

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const DAY = 86_400_000
const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / DAY)
const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(utc(date))
export const weekdayOf = (date: string) => format(date, { weekday: 'long' })
export const shortDate = (date: string) => format(date, { month: 'short', day: 'numeric' })
export const longDate = (date: string) => format(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

export function nextExam(exams: readonly { examName: string; startDate?: string; endDate?: string; isActive?: boolean }[], today: string): ExamWindow | null {
  const ahead = exams
    .filter((e) => e.isActive !== false && e.startDate && e.startDate.slice(0, 10) > today && daysBetween(today, e.startDate.slice(0, 10)) <= EXAM_SOON_DAYS)
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!))[0]
  return ahead ? { name: ahead.examName, start: ahead.startDate!.slice(0, 10), end: (ahead.endDate ?? ahead.startDate!).slice(0, 10) } : null
}

/** `checked` is false when attendance wasn't read, so nothing may be claimed clear. */
export function headline(things: number, exam: ExamWindow | null, today: string, checked = true): string {
  const needs = things === 1 ? '1 thing needs you' : `${things} things need you`
  if (!exam) return things ? `${needs} today.` : checked ? 'Nothing needs you today.' : 'Today in Academics'
  const starts = daysBetween(today, exam.start) === 1 ? 'tomorrow' : daysBetween(today, exam.start) < 7 ? weekdayOf(exam.start) : shortDate(exam.start)
  if (things) return `Exams start ${starts}. ${needs} first.`
  return checked ? `Exams start ${starts}. Nothing needs you first.` : `Exams start ${starts}.`
}

export interface Track {
  /** One cell a day, today first. */
  days: number
  /** The exam days, as grid lines. */
  exam: [from: number, to: number]
  says: string
  /** The same on a phone's width: "Exams, Feb 12 to 22". */
  brief: string
}

export function track(exam: ExamWindow, today: string): Track {
  const from = daysBetween(today, exam.start) + 1
  const to = daysBetween(today, exam.end) + 2
  const dated = (date: string) => `${weekdayOf(date)} ${shortDate(date)}`
  const until = exam.end.slice(0, 7) === exam.start.slice(0, 7) ? String(Number(exam.end.slice(8, 10))) : shortDate(exam.end)
  return { days: to + 1, exam: [from, to], brief: `Exams, ${shortDate(exam.start)} to ${until}`, says: `${/exams?$/i.test(exam.name) ? exam.name : `${exam.name} exams`}, ${dated(exam.start)} to ${dated(exam.end)}` }
}

/** The classes due to take attendance today that haven't. */
export function missingClasses(sections: readonly { sectionId: string; courseName: string; sectionNumber: string; isComplete: boolean; expected?: boolean }[]): MissingClass[] {
  return sections.filter((s) => s.expected !== false && !s.isComplete).map((s) => ({ key: s.sectionId, name: `${s.courseName} ${s.sectionNumber}`.trim() }))
}

/** "7 A, Bella Rivera, and 9 B, Richard Brennan." */
export function classList(classes: readonly MissingClass[]): string {
  const names = classes.map((c) => c.name.replace(/^Grade (?=\d)/, ''))
  if (!names.length) return ''
  if (names.length === 1) return `${names[0]}.`
  const shown = names.slice(0, 6)
  const more = names.length - shown.length
  const join = shown.some((n) => n.includes(',')) ? ', and ' : ' and '
  return more ? `${shown.join(', ')}, and ${more} more.` : `${shown.slice(0, -1).join(', ')}${join}${shown.at(-1)}.`
}

/** "First period ended at 10:15 AM.", once it has. */
export function firstPeriodEnded(periods: readonly { endTime: string; sortOrder?: number; isAcademic?: boolean }[], now: string): string | null {
  const first = periods.filter((p) => p.isAcademic !== false).sort((a, b) => a.endTime.localeCompare(b.endTime))[0]
  if (!first || first.endTime.slice(0, 5) > now) return null
  const [hour = 0, minute = 0] = first.endTime.split(':').map(Number)
  return `First period ended at ${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}.`
}

/** Applications still to be decided: every stage but the two an inquiry ends in. */
export function openInquiries(byStage: Readonly<Record<string, number>>): number {
  return Object.entries(byStage).reduce((n, [stage, count]) => (/^(admitted|lost|closed|declined|withdrawn)$/i.test(stage) ? n : n + count), 0)
}

/** "17 students · 2 absent today, Simon Myers and Zoe Morris, and 1 came in late." */
export function homeroomLine(students: number, marks: readonly { studentId: string; status: string; studentName?: string }[] | null): string {
  const count = students === 1 ? '1 student' : `${students} students`
  if (!marks) return `${count}.`
  if (!marks.length) return `${count} · attendance isn’t taken yet.`
  const absent = marks.filter((m) => m.status === 'absent' || m.status === 'excused')
  const late = marks.filter((m) => m.status === 'late' || m.status === 'tardy').length
  // A few names are read at a glance; more than that is a number.
  const names = absent.length <= 3 && absent.every((m) => m.studentName) ? new Intl.ListFormat('en-US', { type: 'conjunction' }).format(absent.map((m) => m.studentName!)) : ''
  const away = absent.length ? `${absent.length} absent today${names ? `, ${names}` : ''}` : ''
  const came = late ? `${late} came in late` : ''
  if (away && came) return `${count} · ${away}${names ? ',' : ''} and ${came}.`
  if (away || came) return `${count} · ${away || came}.`
  // One mark says nothing about the others.
  return new Set(marks.map((m) => m.studentId)).size >= students ? `${count} · all here today.` : `${count}.`
}

/** "10:15 AM" from "10:15". */
export function clockWords(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}
