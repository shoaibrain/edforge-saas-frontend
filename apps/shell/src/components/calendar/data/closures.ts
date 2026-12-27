/**
 * The days a school is shut, each run of them once and by its own name. A
 * named block ("Winter break") gives its dates; a closed day no block covers
 * goes by the name on that day.
 */
import { addIsoDays } from '@edforge/date-utils'
import type { SchoolYear } from './school-year'

export interface Shut {
  id: string
  title: string
  start: string
  end?: string
  /** Students are off and staff are at school. */
  staffIn?: boolean
  /** A plain description ("Winter break"), not a name ("Labor Day"). */
  common?: boolean
}

export type YearBlock = NonNullable<SchoolYear['blocks']>[number]

const CLOSED = new Set<string>(['holiday', 'non_instructional_day', 'break', 'weather_day'])
const STAFF_IN = new Set<string>(['teacher_only', 'student_holiday', 'in_service'])
const CLOSED_BLOCK = new Set<string>(['religious_festival', 'school_vacation', 'national_observance'])
const CLOSED_REASON = new Set<string>(['holiday', 'vacation', 'break', 'non_instructional'])

const NO_SCHOOL = 'No school'

const isStaffDay = (block: YearBlock) => STAFF_IN.has(block.childEventType ?? '')
export const isClosure = (block: YearBlock) => isStaffDay(block) || (block.childEventType ? CLOSED.has(block.childEventType) : CLOSED_BLOCK.has(block.blockDescriptor))

const iso = (value: string) => value.slice(0, 10)
/** "Winter break": capital only at the start, and more than one word, so never a name such as "Thanksgiving". */
const plain = (title: string) => /^[A-Z][a-z]+( [a-z]+)+$/.test(title)

/** First and last day of a dated thing; `end` only when it runs past one day. */
export function spanOf(start: string, end: string): { start: string; end?: string } {
  return { start: iso(start), ...(iso(end) > iso(start) && { end: iso(end) }) }
}

export function closuresOf({ days, blocks = [] }: Pick<SchoolYear, 'days' | 'blocks'>): Shut[] {
  const shut = blocks.filter(isClosure).map((block): Shut => ({
    id: `closure:${block.blockId}`,
    title: block.blockName,
    ...spanOf(block.startDate, block.endDate),
    ...(isStaffDay(block) && { staffIn: true }),
    ...((isStaffDay(block) || block.blockDescriptor === 'school_vacation') && plain(block.blockName) && { common: true }),
  }))
  const covered = (day: string) => shut.some((each) => each.start <= day && day <= (each.end ?? each.start))
  const runs: Shut[] = []
  // How far the last run reaches with the weekend after it, so a break over two weeks stays one.
  let reach = ''
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const date = iso(day.date)
    if (day.reason === 'weekend' && reach && addIsoDays(reach, 1) === date) {
      reach = date
      continue
    }
    if (day.isInstructionalDay || !CLOSED_REASON.has(day.reason ?? '') || covered(date)) continue
    const title = day.name || NO_SCHOOL
    const last = runs[runs.length - 1]
    if (last?.title === title && addIsoDays(reach, 1) === date) last.end = date
    else runs.push({ id: `closed:${date}`, title, start: date })
    reach = date
  }
  return [...shut, ...runs].sort((a, b) => a.start.localeCompare(b.start))
}
