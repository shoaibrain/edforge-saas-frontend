/**
 * Grade choices for exams, school-first (plan §5.2, R32): the school's
 * `enabledGradeLevels` exactly as stored, custom codes included, never
 * canonicalised in the picker. Canonical codes appear only as the IEMIS hint.
 */
import { GRADE_LEVEL_DESCRIPTOR_CATALOG, getArchetypeDefaults, getGradeLevelLabel } from '@aibrains/shared-types'
import { gradeNumber } from '../school/curriculum'
import { isPrePrimary } from '../school/policy'

export interface GradeChoice {
  value: string
  label: string
}

function labelOf(code: string): string {
  try {
    const label = getGradeLevelLabel(code)
    return label && label !== code ? label : code
  } catch {
    return code
  }
}

/** The school's grade codes as stored, each with its label (or the code itself). */
export function examGradeChoices(enabled: readonly string[] | undefined): GradeChoice[] {
  const seen = new Set<string>()
  const out: GradeChoice[] = []
  for (const raw of enabled ?? []) {
    const code = String(raw).trim()
    if (!code || seen.has(code)) continue
    seen.add(code)
    out.push({ value: code, label: labelOf(code) })
  }
  return out
}

export type GradeGroup = 'pre' | 'g1_5' | 'g6_8' | 'g9plus' | 'other'

const GROUP_ORDER: readonly GradeGroup[] = ['pre', 'g1_5', 'g6_8', 'g9plus', 'other']

export function gradeGroupOf(code: string): GradeGroup {
  if (isPrePrimary(code)) return 'pre'
  const n = gradeNumber(code)
  if (n === null) return 'other'
  if (n <= 5) return 'g1_5'
  if (n <= 8) return 'g6_8'
  return 'g9plus'
}

/** Rows for the grade picker: pre-primary, 1–5, 6–8, 9+, then codes no band names. */
export function examGradeGroups<C extends { value: string }>(choices: readonly C[]): Array<{ group: GradeGroup; choices: C[] }> {
  const by = new Map<GradeGroup, C[]>()
  for (const c of choices) {
    const g = gradeGroupOf(c.value)
    by.set(g, [...(by.get(g) ?? []), c])
  }
  return GROUP_ORDER.filter((g) => by.has(g)).map((group) => ({ group, choices: by.get(group) ?? [] }))
}

/**
 * Grades as a short list in the school's order: runs of numbered grades
 * collapse ("1–10"), others are listed ("Nursery, LKG, 1–5"). `through` words
 * a run where a sentence needs it ("6 to 12").
 */
export function gradeListLabel(codes: readonly string[], order: readonly string[] = [], label: (code: string) => string = labelOf, through?: (from: string, to: string) => string): string {
  if (codes.length === 0) return ''
  const rank = new Map(order.map((c, i) => [c, i]))
  const sorted = [...new Set(codes)].sort((a, b) => {
    const ra = rank.get(a)
    const rb = rank.get(b)
    if (ra !== undefined && rb !== undefined) return ra - rb
    const na = gradeNumber(a)
    const nb = gradeNumber(b)
    if (na !== null && nb !== null) return na - nb
    if (na === null && nb !== null) return -1
    if (na !== null && nb === null) return 1
    return a.localeCompare(b)
  })
  const parts: string[] = []
  let run: number[] = []
  const flush = () => {
    if (run.length >= 3) {
      const [from, to] = [String(run[0]), String(run[run.length - 1])]
      parts.push(through ? through(from, to) : `${from}–${to}`)
    }
    else parts.push(...run.map(String))
    run = []
  }
  for (const code of sorted) {
    const n = gradeNumber(code)
    if (n !== null && String(n) === code.trim()) {
      if (run.length && n !== run[run.length - 1]! + 1) flush()
      run.push(n)
    } else {
      flush()
      parts.push(label(code))
    }
  }
  flush()
  return parts.join(', ')
}

/** Whether the archetype reports to IEMIS, so the picker may show the code a grade is reported under. */
function reportsToIemis(archetype: string | null | undefined): boolean {
  if (!archetype) return false
  try {
    return (getArchetypeDefaults(archetype).complianceForms ?? []).some((f) => String(f).startsWith('IEMIS'))
  } catch {
    return false
  }
}

/**
 * The canonical code a school grade is reported under (PG/NUR → ECD,
 * LKG/UKG → PPC), or null when it is reported as itself.
 * TODO(plan §7, R33): switch to `schoolGradeToCanonical` once
 * @aibrains/shared-types ≥ 0.106.0 is published and the pins move together.
 */
export function reportedAs(code: string, archetype: string | null | undefined): string | null {
  if (!reportsToIemis(archetype)) return null
  const wanted = code.trim().toUpperCase()
  for (const entry of GRADE_LEVEL_DESCRIPTOR_CATALOG.entries ?? []) {
    const aliases = (entry.aliases ?? []).map((a: string) => a.toUpperCase())
    if (aliases.includes(wanted)) {
      const canonical = entry.codeShort ?? entry.code
      return canonical && canonical.toUpperCase() !== wanted ? canonical : null
    }
  }
  return null
}

/** Pass-mark default from the archetype (PABSON 35%, GENERIC 60%), 32% when unknown. */
export function archetypePassPct(archetype: string | null | undefined): number {
  try {
    return archetype ? (getArchetypeDefaults(archetype).promotionDefaults?.passingThresholdPct ?? 32) : 32
  } catch {
    return 32
  }
}
