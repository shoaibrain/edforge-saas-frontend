/** The marks' saved state (P-5 marks board, S11-06): "Saved at 10:47 · average 31.5 from 24 totals". */
import { formatSchoolTime } from '@edforge/date-utils'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface MarksAverage {
  /** Mean of the entered totals, to one decimal. */
  value: number
  /** How many totals it is taken from. */
  of: number
}

/** Mean of the totals given (rounded to one decimal); null when there are none, never a 0. */
export function averageOf(totals: readonly number[]): MarksAverage | null {
  if (totals.length === 0) return null
  return { value: Math.round((totals.reduce((s, v) => s + v, 0) / totals.length) * 10) / 10, of: totals.length }
}

export function markSavedLine(savedAt: number, average: MarksAverage | null, t: Translate, language: string, n: (value: number) => string): string {
  const at = t('p5.marks.savedAt', { time: formatSchoolTime(new Date(savedAt), { language }) })
  return average ? `${at} · ${t('p5.marks.average', { count: average.of, value: n(average.of), avg: n(average.value) })}` : at
}
