/**
 * The overview's words for an exam and its grades, in the reader's language
 * and digits.
 */
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { bsOf } from '@edforge/date-utils'
import { gradeRank, gradeWord } from '../school/classes/classes-model'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** An exam's name inside a sentence: "Second terminal exam" → "second terminal exam"; an acronym stays. */
export function examInSentence(name: string, language: string): string {
  if (/^ne\b/i.test(language) || name.length < 2) return name
  return /^[A-Z][a-z]/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name
}

/** "Grade 7", "Grades 1 to 5", "Grades 9 and 10", else the grades listed. */
export function gradesText(grades: readonly string[] | undefined, t: Translate, digits: (s: string) => string, language: string): string {
  const list = [...new Set(grades ?? [])].sort((a, b) => gradeRank(a) - gradeRank(b))
  if (list.length === 0) return ''
  if (list.length === 1) return gradeWord(list[0]!, t, digits)
  const numbers = list.map((g) => (/^\d+$/.test(g) ? Number(g) : NaN))
  const run = numbers.every((n, i) => !Number.isNaN(n) && (i === 0 || n === numbers[i - 1]! + 1))
  if (run && list.length === 2) return t('moduleOverview.today.grades.pair', { a: digits(String(numbers[0])), b: digits(String(numbers[1])) })
  if (run) return t('moduleOverview.today.grades.range', { from: digits(String(numbers[0])), to: digits(String(numbers[numbers.length - 1])) })
  return new Intl.ListFormat(language, { style: 'long', type: 'conjunction' }).format(list.map((g) => gradeWord(g, t, digits)))
}

/** The day of the month in the school's calendar: 1 Poush is 1. */
export function schoolDayNumber(date: string): number {
  if (getSchoolContext().resolvedSettings?.calendarSystem === 'bikram_sambat') {
    const bs = bsOf(date)
    if (bs) return bs.day
  }
  return Number(date.slice(8, 10))
}
