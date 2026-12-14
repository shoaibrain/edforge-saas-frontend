import { InlineAlert } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { MonthlyAttendanceReport } from '../../../services/academics.service'

const KINDS = ['orphanRecords', 'outOfSpanRecords', 'offCalendarRecords', 'pendingStudents', 'undatedExitStudents'] as const

/** Shown when the server says the month's figures are partial (`complete === false`), with what it could not place. */
export function ReportIncomplete({ report }: { report: Pick<MonthlyAttendanceReport, 'complete' | 'anomalies'> }) {
  const { t } = useAcademicsI18n()
  if (report.complete !== false) return null
  const lines = KINDS.filter((k) => (report.anomalies?.[k] ?? 0) > 0)
  return (
    <InlineAlert variant="warning" title={t('school.report.partial.title')}>
      <p className="m-0">{t('school.report.partial.body')}</p>
      {lines.length > 0 && (
        <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
          {lines.map((k) => (
            <li key={k}>{t(`school.report.partial.${k}`, { count: report.anomalies?.[k] ?? 0 })}</li>
          ))}
        </ul>
      )}
    </InlineAlert>
  )
}
