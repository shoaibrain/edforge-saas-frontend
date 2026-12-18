import type { FixProblem, ImportClass, ImportField } from '../../../../lib/school/import'

export interface ImportWords {
  t: (key: string, values?: Record<string, unknown>) => string
  n: (value: number) => string
  list: (items: readonly string[]) => string
  classLabel: (grade: string, letter: string) => string
  gradeLabel: (grade: string) => string
  fieldLabels: Record<ImportField, string>
  classes: readonly ImportClass[]
  language: string
  adDate: (iso: string) => string
}

export const k = (key: string) => `school.students.import.${key}`

export const cellText = (v: unknown) => String(v ?? '').trim()

export function whyText(w: ImportWords, p: FixProblem): string {
  return p.key === 'server' ? String(p.values?.message ?? '') : w.t(k(`why.${p.key}`), p.values)
}
