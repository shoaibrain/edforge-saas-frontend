import { Button } from '@edforge/ui'
import { schoolDateParts } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../../lib/i18n'
import type { GenericImportJob } from '../../../../types/wave1'

/** The school's latest imports: where an import left running is found again. */
export function RecentImports({ jobs, failed, onRetry }: { jobs?: GenericImportJob[]; failed: boolean; onRetry: () => void }) {
  const { t, locale } = useAcademicsI18n()
  if (failed) {
    return (
      <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
        {t('school.students.import.recent.failed')}
        <Button variant="link" size="sm" className="h-auto px-0" onClick={onRetry}>{t('school.students.import.checkAgain')}</Button>
      </p>
    )
  }
  if (!jobs?.length) return null
  return (
    <section aria-labelledby="imp-recent-h" className="flex flex-col gap-2">
      <h2 id="imp-recent-h" className="m-0 px-1 text-base font-semibold text-[rgb(var(--text-primary))]">{t('school.students.import.recent.title')}</h2>
      <ul className="m-0 flex list-none flex-col divide-y divide-[rgb(var(--separator))] rounded-[12px] bg-[rgb(var(--background-secondary))] px-4 py-0">
        {jobs.map((j) => {
          const when = schoolDateParts(j.createdAt, 'medium', { secondary: true, language: locale })
          return (
            <li key={j.jobId} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[rgb(var(--text-primary))]">{when?.primary ?? '—'}</span>
                {when?.secondary && <span className="text-xs text-[rgb(var(--text-secondary))]">{when.secondary}</span>}
              </span>
              <span className="text-[rgb(var(--text-secondary))]">{t('school.students.import.fileRows', { count: j.totalRows })}</span>
              {j.status === 'succeeded' && <span className="text-[rgb(var(--text-secondary))]">{t('school.students.import.addedCount', { count: j.studentsCreated })}</span>}
              <span className="text-[rgb(var(--text-secondary))]">{t(`school.students.import.recent.status.${j.status}`)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
