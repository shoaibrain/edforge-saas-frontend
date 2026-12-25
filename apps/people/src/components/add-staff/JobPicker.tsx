/**
 * The job, one row of chips as drawn. The sign-in role that follows from it is
 * said in the Sign-in step, never as a second list here. Disabled in Edit
 * staff: the job belongs to a school assignment (Work tab).
 */
import type { StaffRole } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { JOB_FAMILIES, jobKey } from '../../lib/people'
import { ChoiceChip } from '../people-ui/choices'

export function JobPicker({ value, onChange, invalid, describedBy, disabled }: { value?: StaffRole; onChange: (job: StaffRole) => void; invalid?: boolean; describedBy?: string; disabled?: boolean }) {
  const { t } = useTranslation('people')
  return (
    <div
      className="flex flex-wrap gap-2"
      role="radiogroup"
      aria-label={t('addStaff.job.label')}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
    >
      {JOB_FAMILIES.flatMap((f) => f.jobs).map((j) => (
        <ChoiceChip key={j} on={value === j} tone="neutral" icon={null} disabled={disabled} onClick={() => onChange(j)}>
          {t(jobKey(j))}
        </ChoiceChip>
      ))}
    </div>
  )
}
