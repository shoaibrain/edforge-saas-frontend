import { formatSchoolDate } from '@edforge/date-utils'
import type { GuardianFormResponseDto, GuardianFormStudentResponseDto } from '@aibrains/shared-types'

export type Answer = GuardianFormStudentResponseDto
export type Question = GuardianFormResponseDto['questions'][number]

export interface Room {
  sectionId: string
  name: string
  students: Array<{ studentId: string; name: string; number?: string }>
}

export interface Child {
  studentId: string
  name: string
  /** The school's own ID for them. */
  number?: string
  /** Undefined: nothing has come back for them. */
  answer?: Answer
}

/** The classrooms a form's children sit in, each child once. */
export function placeChildren(rooms: readonly Room[], answers: readonly Answer[], missing: readonly string[]) {
  const answered = new Map(answers.map((a) => [a.studentId, a]))
  const asked = new Set([...answered.keys(), ...missing])
  const placed = new Set<string>()
  const groups = rooms.flatMap((room) => {
    const children: Child[] = []
    for (const s of room.students) {
      if (!asked.has(s.studentId) || placed.has(s.studentId)) continue
      placed.add(s.studentId)
      children.push({ studentId: s.studentId, name: s.name, number: s.number, answer: answered.get(s.studentId) })
    }
    return children.length ? [{ sectionId: room.sectionId, name: room.name, children }] : []
  })
  return { groups, unplaced: asked.size - placed.size }
}

/** A form that opens with a yes-or-no question is one the faces and the first line speak for. */
export const headline = (questions: readonly Question[]) => (questions[0]?.type === 'yes_no' ? questions[0] : undefined)

export function word(child: Child, lead: Question | undefined, closed: boolean): { text: string; tone: 'yes' | 'no' | 'missing' } {
  if (!child.answer) return { text: closed ? 'Didn’t answer' : 'Not yet', tone: 'missing' }
  const value = lead ? child.answer.answers[lead.id] : undefined
  if (value === true) return { text: 'Yes', tone: 'yes' }
  if (value === false) return { text: 'No', tone: 'no' }
  return { text: 'Answered', tone: 'yes' }
}

export function leadLine(questions: readonly Question[], answers: readonly Answer[], missing: number, closed: boolean, rooms?: string): string {
  const total = answers.length + missing
  if (answers.length === 0) return closed ? 'No family answered' : 'No family has answered yet'
  const still = closed ? 'didn’t answer' : missing === 1 ? 'hasn’t answered' : 'haven’t answered'
  const lead = headline(questions)
  if (!lead) return `${answers.length} of ${total} families${rooms ? ` in ${rooms}` : ''} have answered · ${missing} ${still}`
  const yes = answers.filter((a) => a.answers[lead.id] === true).length
  const no = answers.filter((a) => a.answers[lead.id] === false).length
  return `${yes} of ${total} families said yes · ${no} said no · ${missing} ${still}`
}

/** One question's answers summed: parts of a whole, or what families wrote. */
export function tally(q: Question, answers: readonly Answer[]) {
  const given = answers.filter((a) => a.answers[q.id] !== undefined && a.answers[q.id] !== '')
  const blank = answers.length - given.length
  if (q.type === 'text') return { kind: 'text' as const, written: given.map((a) => ({ answer: a, text: String(a.answers[q.id]) })), blank }
  const choices: Array<[string, string | boolean]> = q.type === 'yes_no' ? [['said yes', true], ['said no', false]] : (q.options ?? []).map((o) => [o, o])
  return { kind: 'parts' as const, parts: choices.map(([label, value]) => ({ label, count: given.filter((a) => a.answers[q.id] === value).length })), blank }
}

export const answerText = (value: string | boolean | undefined) => (value === true ? 'Yes' : value === false ? 'No' : value ? value : 'Left blank')

/** A school day as the family form pages say it: "Monday, Mar 1". */
export function dayWords(date: string): string {
  const day = date.slice(0, 10)
  return `${formatSchoolDate(day, 'weekday').split(',')[0]}, ${formatSchoolDate(day, 'monthDay')}`
}
