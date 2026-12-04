/**
 * Option lists keyed on the tenant's archetype. A PABSON school runs
 * Playgroup, Nursery, LKG and UKG before Grade 1: the US Pre-K and
 * Kindergarten and the reporting bands ECD and PPC (the report-time
 * projection) are not class names it picks, and a charter school is not a
 * kind of school it can be. Other archetypes keep the full lists.
 */
import { ORDERED_GRADES, getDefaultGradeRange } from '@aibrains/shared-types'

const PABSON_GRADES = ['PG', 'NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const
const PABSON_HIDDEN_SCHOOL_TYPES = new Set(['charter'])

/** A new PABSON school: a private school from Playgroup to Grade 10. */
export const PABSON_NEW_SCHOOL = { schoolType: 'private', gradeStart: 'PG', gradeEnd: '10' } as const

const isPabson = (archetype: string | null | undefined) => archetype === 'PABSON'

/** The grade codes a school of this archetype picks from, or null for the whole catalog. */
export function gradeCodesFor(archetype: string | null | undefined): readonly string[] | null {
  return isPabson(archetype) ? PABSON_GRADES : null
}

/** The school types offered, keeping `current` so an existing value still shows. */
export function schoolTypesFor<T extends string>(types: readonly T[], archetype: string | null | undefined, current?: string): T[] {
  if (!isPabson(archetype)) return [...types]
  return types.filter((type) => !PABSON_HIDDEN_SCHOOL_TYPES.has(type) || type === current)
}

/** The archetype's grades from `start` to `end`, in catalog order. */
export function gradesInRange(archetype: string | null | undefined, start: string, end: string): string[] {
  const order = ORDERED_GRADES as readonly string[]
  const from = order.indexOf(start)
  const to = order.indexOf(end)
  if (from === -1 || to === -1 || from > to) return []
  const codes = gradeCodesFor(archetype) ?? order
  return codes.filter((code) => {
    const i = order.indexOf(code)
    return i >= from && i <= to
  })
}

/** A school type's usual grades, moved onto the archetype's own early years. */
export function defaultGradeRangeFor(schoolType: string, archetype: string | null | undefined): { start: string; end: string } {
  const range = getDefaultGradeRange(schoolType)
  const codes = gradeCodesFor(archetype)
  if (!codes) return range
  return { start: codes.includes(range.start) ? range.start : codes[0], end: codes.includes(range.end) ? range.end : codes[codes.length - 1] }
}
