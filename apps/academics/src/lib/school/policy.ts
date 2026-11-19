/**
 * Grading-policy rules shared by the Classrooms, Gradebook, Insights and
 * Grading policies tabs: the school's default policy, its letter bands, the
 * pass mark, and how a term mark becomes a letter. Pure, so pages and tests
 * share one implementation.
 *
 * A mark is rounded to two decimals with the policy's rule before it is
 * matched to a letter, the order the server applies. Terminal-fail letters
 * (NG) sit outside the 0–100 scale and are never matched by percent.
 */

export type RoundingRule = 'nearest' | 'up' | 'down'

export interface PolicyLetter {
  letter: string
  minPercentage: number
  maxPercentage: number
  gpaPoints: number
  isPassing?: boolean
  isTerminalFail?: boolean
  displayName?: string
}

export interface PolicyLike {
  isDefault?: boolean
  letterGrades?: readonly PolicyLetter[]
  minimumPassingGrade?: number | null
  roundingRule?: RoundingRule
}

export interface LetterBand {
  letter: string
  min: number
  max: number
  gpa: number
  passing: boolean
  displayName?: string
}

/** The policy that grades every classroom: the default, else the first. */
export function defaultPolicy<P extends { isDefault?: boolean }>(policies: readonly P[] | undefined | null): P | null {
  if (!policies || policies.length === 0) return null
  return policies.find((p) => p.isDefault) ?? policies[0]
}

/** A percent rounded to two decimals by the policy's rule. */
export function roundPercent(value: number, rule: RoundingRule = 'nearest'): number {
  const scaled = value * 100
  // Guard against binary noise: 79.995 * 100 is 7999.499999… in floating point.
  const fixed = Math.round(scaled * 1e6) / 1e6
  const rounded = rule === 'up' ? Math.ceil(fixed) : rule === 'down' ? Math.floor(fixed) : Math.round(fixed)
  return rounded / 100
}

export function passMark(policy: PolicyLike | null | undefined): number | null {
  return typeof policy?.minimumPassingGrade === 'number' ? policy.minimumPassingGrade : null
}

/** Letter bands on the 0–100 scale, best first. Terminal-fail letters are left out. */
export function letterBands(policy: PolicyLike | null | undefined): LetterBand[] {
  const pm = passMark(policy)
  return (policy?.letterGrades ?? [])
    .filter((l) => !l.isTerminalFail)
    .map((l) => ({
      letter: l.letter,
      min: l.minPercentage,
      max: l.maxPercentage,
      gpa: l.gpaPoints,
      passing: typeof l.isPassing === 'boolean' ? l.isPassing : pm !== null ? l.minPercentage >= pm : true,
      displayName: l.displayName,
    }))
    .sort((a, b) => b.min - a.min)
}

/** The letter a term mark earns, after rounding; null outside 0–100 or with no scale. */
export function letterFor(percent: number, policy: PolicyLike | null | undefined): LetterBand | null {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return null
  const p = roundPercent(percent, policy?.roundingRule ?? 'nearest')
  return letterBands(policy).find((b) => p >= b.min && p <= b.max) ?? null
}

// Operational pre-primary codes and the canonical descriptors they report as
// (PG, NUR → ECD; LKG, UKG → PPC), plus pre-kindergarten and kindergarten
// (K, KG): Ed-Fi treats K as its own grade, but schools here grade it as
// pre-primary, without pass or fail.
const PRE_PRIMARY = new Set(['ECD', 'PPC', 'PG', 'NUR', 'LKG', 'UKG', 'PK', 'K', 'KG'])

/** Pre-primary grades are shown with marks but never judged pass or fail. */
export function isPrePrimary(grade: string | null | undefined): boolean {
  return !!grade && PRE_PRIMARY.has(grade.trim().toUpperCase())
}

/** A classroom is pre-primary when every grade its course teaches is. */
export function isPrePrimaryCourse(gradeLevels: readonly string[] | null | undefined): boolean {
  return !!gradeLevels && gradeLevels.length > 0 && gradeLevels.every(isPrePrimary)
}
