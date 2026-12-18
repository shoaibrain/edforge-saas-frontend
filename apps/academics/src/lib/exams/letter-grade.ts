/**
 * Letter grades by the 2078 letter-grading directive, as the mark ledger
 * shows them while marks go in (AC-10): A+ from 90%, A 80, B+ 70, B 60, C+ 50,
 * C 40, D 35, NG below 35. Each part is held to its own pass mark (theory
 * 35%, practical 40% on the paper's parts), and a paper with a part under its
 * pass mark is NG whatever its total, with that part named. No grace marks.
 */

export type Letter = 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' | 'NG'

const BANDS: ReadonlyArray<readonly [number, Letter, number]> = [
  [90, 'A+', 4.0],
  [80, 'A', 3.6],
  [70, 'B+', 3.2],
  [60, 'B', 2.8],
  [50, 'C+', 2.4],
  [40, 'C', 2.0],
  [35, 'D', 1.6],
]

export function letterFor(percent: number): { letter: Letter; gp: number } {
  for (const [from, letter, gp] of BANDS) if (percent >= from) return { letter, gp }
  return { letter: 'NG', gp: 0 }
}

export interface GradedPart {
  code: string
  label: string
  value: number
  full: number
  pass: number
}

export interface PaperGrade {
  total: number
  letter: Letter
  gp: number
  /** The first part under its pass mark, with that pass mark as a share of the part ("Theory under 35%"). */
  failed: { code: string; label: string; passPercent: number } | null
}

export function paperGrade(parts: readonly GradedPart[], full: number): PaperGrade {
  const total = parts.reduce((n, p) => n + p.value, 0)
  const under = parts.find((p) => p.value < p.pass)
  if (under) return { total, letter: 'NG', gp: 0, failed: { code: under.code, label: under.label, passPercent: Math.round((under.pass / under.full) * 100) } }
  const { letter, gp } = letterFor(full > 0 ? (total / full) * 100 : 0)
  return { total, letter, gp, failed: null }
}
