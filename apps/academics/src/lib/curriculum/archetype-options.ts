/**
 * Course option lists keyed on the tenant's archetype. Honors, AP, IB and
 * dual enrollment, and the US state curricula, are not choices a PABSON
 * school makes; other archetypes keep every option. A value a course already
 * has stays listed so editing it does not drop it.
 */
const PABSON_HIDDEN_COURSE_TYPES = new Set(['honors', 'ap', 'ib', 'dual_enrollment'])
const PABSON_HIDDEN_CURRICULA = new Set(['TEKS', 'CCSS'])

function keep<T extends { value: string }>(options: readonly T[], hidden: Set<string>, archetype: string | null | undefined, current?: string): T[] {
  if (archetype !== 'PABSON') return [...options]
  return options.filter((o) => !hidden.has(o.value) || o.value === current)
}

export const courseTypesFor = <T extends { value: string }>(options: readonly T[], archetype: string | null | undefined, current?: string) =>
  keep(options, PABSON_HIDDEN_COURSE_TYPES, archetype, current)

export const curriculaFor = <T extends { value: string }>(options: readonly T[], archetype: string | null | undefined, current?: string) =>
  keep(options, PABSON_HIDDEN_CURRICULA, archetype, current)
