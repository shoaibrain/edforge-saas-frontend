/**
 * What the leader's Academics overview says (design academics/overview): the
 * headline, the line from today to the exams, what needs someone and what waits.
 */
import { english, type Words } from './words'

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
export function nextExam(exams: readonly { examName: string; startDate?: string; endDate?: string; isActive?: boolean }[], today: string): ExamWindow | null {
  const ahead = exams
    .filter((e) => e.isActive !== false && e.startDate && e.startDate.slice(0, 10) > today && daysBetween(today, e.startDate.slice(0, 10)) <= EXAM_SOON_DAYS)
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!))[0]
  return ahead ? { name: ahead.examName, start: ahead.startDate!.slice(0, 10), end: (ahead.endDate ?? ahead.startDate!).slice(0, 10) } : null
}

/** `checked` is false when attendance wasn't read, so nothing may be claimed clear. */
export function headline(things: number, exam: ExamWindow | null, today: string, checked = true, w: Words = english): string {
  const needs = things === 1 ? w.t('head.needOne', '{{n}} thing needs you', { n: w.num(1) }) : w.t('head.needMany', '{{n}} things need you', { n: w.num(things) })
  if (!exam) return things ? w.t('head.today', '{{needs}} today.', { needs }) : checked ? w.t('head.nothing', 'Nothing needs you today.') : w.t('head.unchecked', 'Today in Academics')
  const away = daysBetween(today, exam.start)
  const starts = away === 1 ? w.t('head.tomorrow', 'tomorrow') : away < 7 ? w.weekday(exam.start) : w.short(exam.start)
  const lead = w.t('head.examsStart', 'Exams start {{when}}.', { when: starts })
  if (things) return `${lead} ${w.t('head.first', '{{needs}} first.', { needs })}`
  return checked ? `${lead} ${w.t('head.nothingFirst', 'Nothing needs you first.')}` : lead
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

export function track(exam: ExamWindow, today: string, w: Words = english): Track {
  const from = daysBetween(today, exam.start) + 1
  const to = daysBetween(today, exam.end) + 2
  const dated = (date: string) => (w.isEnglish ? `${w.weekday(date)} ${w.short(date)}` : `${w.weekday(date)}, ${w.short(date)}`)
  const name = /exams?$/i.test(exam.name) ? exam.name : w.t('track.named', '{{name}} exams', { name: exam.name })
  return {
    days: to + 1,
    exam: [from, to],
    brief: w.t('track.brief', 'Exams, {{from}} to {{to}}', { from: w.short(exam.start), to: w.until(exam.start, exam.end) }),
    says: w.t('track.says', '{{name}}, {{from}} to {{to}}', { name, from: dated(exam.start), to: dated(exam.end) }),
  }
}

/** The classes due to take attendance today that haven't. */
export function missingClasses(sections: readonly { sectionId: string; courseName: string; sectionNumber: string; isComplete: boolean; expected?: boolean }[]): MissingClass[] {
  return sections.filter((s) => s.expected !== false && !s.isComplete).map((s) => ({ key: s.sectionId, name: `${s.courseName} ${s.sectionNumber}`.trim() }))
}

/** "7 A, Bella Rivera, and 9 B, Richard Brennan." */
export function classList(classes: readonly MissingClass[], w: Words = english): string {
  const names = classes.map((c) => c.name.replace(/^Grade (?=\d)/, ''))
  if (!names.length) return ''
  const end = w.isEnglish ? '.' : '।'
  if (names.length === 1) return `${names[0]}${end}`
  const shown = names.slice(0, 6)
  const more = names.length - shown.length
  if (more) return w.t('list.more', '{{names}}, and {{n}} more.', { names: shown.join(', '), n: w.num(more) })
  if (!w.isEnglish) return `${w.list(shown)}${end}`
  const join = shown.some((n) => n.includes(',')) ? ', and ' : ' and '
  return `${shown.slice(0, -1).join(', ')}${join}${shown.at(-1)}.`
}

/** "First period ended at 10:15 AM.", once it has. */
export function firstPeriodEnded(periods: readonly { endTime: string; sortOrder?: number; isAcademic?: boolean }[], now: string, w: Words = english): string | null {
  const first = periods.filter((p) => p.isAcademic !== false).sort((a, b) => a.endTime.localeCompare(b.endTime))[0]
  if (!first || first.endTime.slice(0, 5) > now) return null
  return w.t('periodEnded', 'First period ended at {{time}}.', { time: w.clock(first.endTime) })
}

/** Applications still to be decided: every stage but the two an inquiry ends in. */
export function openInquiries(byStage: Readonly<Record<string, number>>): number {
  return Object.entries(byStage).reduce((n, [stage, count]) => (/^(admitted|lost|closed|declined|withdrawn)$/i.test(stage) ? n : n + count), 0)
}

/** "17 students · 2 absent today, Simon Myers and Zoe Morris, and 1 came in late." */
export function homeroomLine(students: number, marks: readonly { studentId: string; status: string; studentName?: string }[] | null, w: Words = english): string {
  const count = w.t(students === 1 ? 'home.students_one' : 'home.students_other', students === 1 ? '{{n}} student' : '{{n}} students', { n: w.num(students) })
  const end = w.isEnglish ? '.' : '।'
  if (!marks) return `${count}${end}`
  if (!marks.length) return `${count} · ${w.t('home.notTaken', 'attendance isn’t taken yet.')}`
  const absent = marks.filter((m) => m.status === 'absent' || m.status === 'excused')
  const late = marks.filter((m) => m.status === 'late' || m.status === 'tardy').length
  // A few names are read at a glance; more than that is a number.
  const names = absent.length <= 3 && absent.every((m) => m.studentName) ? w.list(absent.map((m) => m.studentName!)) : ''
  const absentWords = w.t('home.absent', '{{n}} absent today', { n: w.num(absent.length) })
  const away = absent.length ? `${absentWords}${names ? `, ${names}` : ''}` : ''
  const came = late ? w.t('home.late', '{{n}} came in late', { n: w.num(late) }) : ''
  if (away && came) return `${count} · ${w.isEnglish ? `${away}${names ? ',' : ''} and ${came}` : `${away}, ${came}`}${end}`
  if (away || came) return `${count} · ${away || came}${end}`
  // One mark says nothing about the others.
  return new Set(marks.map((m) => m.studentId)).size >= students ? `${count} · ${w.t('home.allHere', 'all here today.')}` : `${count}${end}`
}
