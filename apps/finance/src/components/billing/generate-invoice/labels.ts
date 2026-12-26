import type { AcademicYearOption } from '@edforge/finance-services'
import { UNKNOWN_GRADE } from './selection'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** "Grade 4" for a numbered grade; a school's own code (ECD, LKG) as it is. */
export function gradeLabelOf(grade: string, t: Translate): string {
  if (!grade || grade === UNKNOWN_GRADE) return t('generateInvoices.unknownGrade')
  if (grade === 'K') return t('generateInvoices.kindergarten')
  if (grade === 'PK') return t('generateInvoices.preK')
  return /^\d+$/.test(grade) ? t('generateInvoices.gradeLabel', { grade }) : grade
}

/** Years an invoice can be billed in: active or planning, most recent first. */
export function usableAcademicYears(data: unknown): AcademicYearOption[] {
  const years = Array.isArray(data) ? (data as AcademicYearOption[]) : []
  return years
    .filter((y) => y.status === 'active' || y.status === 'planning')
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
}
