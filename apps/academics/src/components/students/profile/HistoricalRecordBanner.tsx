/**
 * Shown on a profile when the student has left this school and their record
 * now belongs to another one: this school still sees who they were and their
 * enrollments here (what its invoices, statements and receipts need).
 */
import { InlineAlert } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { useAcademicYears } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { HistoricalStudent } from '../../../types/wave1'

export function HistoricalRecordBanner({ record }: { record: HistoricalStudent }) {
  const { t } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const years = useAcademicYears(record.historicalSchoolId)
  const yearLabel = useYearLabel()
  const yearName = (id: string) => yearLabel(years.data?.find((y) => y.yearId === id))
  const day = (value: string) => format(value, 'medium', { secondary: true })
  const statusWord = (status: string) => {
    const word = t(`status.${status}`)
    return word === `status.${status}` ? status : word
  }

  return (
    <InlineAlert variant="info" title={t('school.students.historical.title', { name: record.fullName || `${record.firstName} ${record.lastName}` })}>
      <span className="block">{t('school.students.historical.body')}</span>
      {record.enrollmentsAtSchool.length > 0 && (
        <ul aria-label={t('school.students.historical.list')} className="mt-2 flex flex-col gap-1">
          {record.enrollmentsAtSchool.map((e) => (
            <li key={`${e.academicYearId}-${e.gradeLevel}`} className="text-[rgb(var(--text-primary))]">
              <b className="font-semibold">{yearName(e.academicYearId) || t('school.students.historical.year')}</b>
              {' · '}
              {t('gradeLabel', { level: e.gradeLevel })}
              {' · '}
              {statusWord(e.status)}
              {e.entryDate && (
                <span className="text-[rgb(var(--text-secondary))]">
                  {' · '}
                  {e.exitWithdrawDate ? t('school.students.historical.span', { from: day(e.entryDate), to: day(e.exitWithdrawDate) }) : t('school.students.historical.from', { from: day(e.entryDate) })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </InlineAlert>
  )
}
