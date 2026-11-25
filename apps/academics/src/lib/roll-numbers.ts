/**
 * Classroom roll numbers: the editor's rows, the repeat check, "number by
 * name", the requests a save makes, and its refusals. A roll is unique among
 * the classroom's current students, compared ignoring case as the server does.
 */
import { readApiError } from '@edforge/api-client/errors'
import { SECTION_ROLL_NUMBERS_MAX_ITEMS, type RollNumberItem, type RosterStudentWave1 } from '../types/wave1'

type T = (key: string, options?: Record<string, unknown>) => string

export interface RollRow {
  studentId: string
  name: string
  number: string
  grade: string
  saved: string | null
}

const byName = (a: RollRow, b: RollRow) => a.name.localeCompare(b.name)

/** Students with a roll first, in roll order; then the rest by name. */
export function rollRows(students: readonly RosterStudentWave1[]): RollRow[] {
  return students
    .map((s) => ({
      studentId: s.studentId,
      name: s.studentName?.trim() || s.studentNumber || s.studentId,
      number: s.studentNumber ?? '',
      grade: s.currentGradeLevel ?? '',
      saved: s.rollNumber ?? null,
    }))
    .sort((a, b) => {
      if (a.saved && b.saved) return a.saved.localeCompare(b.saved, undefined, { numeric: true }) || byName(a, b)
      if (a.saved || b.saved) return a.saved ? -1 : 1
      return byName(a, b)
    })
}

/** What a typed roll saves as: trimmed, and empty clears it. */
export function rollValue(text: string): string | null {
  return text.trim() || null
}

/** Rolls 1 to N in name order. */
export function numberByName(rows: readonly RollRow[]): Record<string, string> {
  return Object.fromEntries([...rows].sort(byName).map((r, i) => [r.studentId, String(i + 1)]))
}

/** Each student whose roll another student also has, with the other students' ids. */
export function repeatedRolls(values: ReadonlyMap<string, string | null>): Map<string, string[]> {
  const holders = new Map<string, string[]>()
  for (const [id, roll] of values) {
    if (!roll) continue
    const key = roll.toLowerCase()
    holders.set(key, [...(holders.get(key) ?? []), id])
  }
  const out = new Map<string, string[]>()
  for (const ids of holders.values()) {
    if (ids.length < 2) continue
    for (const id of ids) out.set(id, ids.filter((other) => other !== id))
  }
  return out
}

/**
 * The requests that save `changes`, in order, each of at most `max` items.
 * The server checks each request against the whole classroom, so a swap split
 * across two requests would be refused as taken. When the changes need more
 * than one request, a student whose current roll goes to someone else is
 * cleared first.
 */
export function rollNumberBatches(
  saved: ReadonlyMap<string, string | null>,
  changes: readonly RollNumberItem[],
  max: number = SECTION_ROLL_NUMBERS_MAX_ITEMS,
): RollNumberItem[][] {
  if (changes.length <= max) return changes.length > 0 ? [[...changes]] : []
  const takers = new Map<string, string>()
  for (const c of changes) if (c.rollNumber) takers.set(c.rollNumber.toLowerCase(), c.studentId)
  const blocking = new Set(
    changes
      .filter((c) => {
        const current = saved.get(c.studentId)
        const taker = current ? takers.get(current.toLowerCase()) : undefined
        return taker !== undefined && taker !== c.studentId
      })
      .map((c) => c.studentId),
  )
  const clear = [...blocking].map((studentId) => ({ studentId, rollNumber: null }))
  const set = changes.filter((c) => !(blocking.has(c.studentId) && c.rollNumber === null))
  return [...chunk(clear, max), ...chunk(set, max)]
}

function chunk<X>(items: readonly X[], size: number): X[][] {
  const out: X[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export interface RollRefusal {
  text: string
  /** The roster changed under the editor: read it again before the next save. */
  reload: boolean
}

/** A refused roll-number save in plain words, by its code. */
export function rollNumberRefusal(err: unknown, t: T, nameOf: (studentId: string) => string): RollRefusal {
  const { code, message, payload } = readApiError(err)
  const meta = (payload.meta ?? {}) as { taken?: Array<{ rollNumber: string; studentIds: string[] }> }
  const say = (key: string, values?: Record<string, unknown>, reload = false): RollRefusal => ({
    text: t(`classrooms.people.rolls.refusal.${key}`, values),
    reload,
  })
  switch (code) {
    case 'ROLL_NUMBERS_DISABLED':
      return say('disabled')
    case 'ROLL_NUMBER_TAKEN':
      return say('taken', {
        list: (meta.taken ?? [])
          .map(({ rollNumber, studentIds }) => t('classrooms.people.rolls.refusal.takenBy', { roll: rollNumber, names: studentIds.map(nameOf).join(', ') }))
          .join(' '),
      }, true)
    case 'ROLL_NUMBERS_CHANGED':
      return say('changed', undefined, true)
    case 'SECTION_ENROLLMENT_CHANGED':
    case 'SECTION_STUDENT_NOT_ENROLLED':
    case 'ROLL_NUMBER_STUDENT_REPEATED':
      return say('rosterChanged', undefined, true)
    case 'SECTION_CLOSED':
      return say('closed')
    case 'SECTION_OUT_OF_SCOPE':
      return say('outOfScope')
    case 'SECTION_NOT_FOUND':
      return say('notFound')
    default:
      return code ? { text: message, reload: false } : say('failed')
  }
}
