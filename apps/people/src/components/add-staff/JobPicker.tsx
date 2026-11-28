/**
 * The job, picked from four labelled families of chips (Teaching violet,
 * Leadership orange, Office gold, Care and support teal). The sign-in role
 * that follows from it is shown under the picker, never as a second list here.
 * Disabled in Edit staff: the job belongs to a school assignment (Work tab).
 */
import type { ReactNode } from 'react'
import { BookOpen, Briefcase, Building2, Crown, HandHeart, HeartPulse, Laptop, Library, School, Sparkles, UserRoundCog } from 'lucide-react'
import type { StaffRole } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { JOB_FAMILIES, jobKey } from '../../lib/people'
import { ChoiceChip } from '../people-ui/choices'
import { FILL } from '../people-ui/tones'
import { cn } from '@edforge/ui'

const ICON: Record<StaffRole, ReactNode> = {
  teacher: <BookOpen />,
  substitute: <School />,
  principal: <Crown />,
  vice_principal: <UserRoundCog />,
  admin_staff: <Building2 />,
  it_staff: <Laptop />,
  contractor: <Briefcase />,
  counselor: <HandHeart />,
  nurse: <HeartPulse />,
  librarian: <Library />,
  support_staff: <Sparkles />,
}

export function JobPicker({ value, onChange, invalid, describedBy, disabled }: { value?: StaffRole; onChange: (job: StaffRole) => void; invalid?: boolean; describedBy?: string; disabled?: boolean }) {
  const { t } = useTranslation('people')
  return (
    <div
      className="flex flex-col divide-y divide-dashed divide-[rgb(var(--border-primary)/0.35)] rounded-2xl bg-[rgb(var(--crayon-teal-soft)/0.35)] px-4 py-1"
      role="radiogroup"
      aria-label={t('addStaff.job.label')}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
    >
      {JOB_FAMILIES.map((f) => (
        <div key={f.family} className="grid grid-cols-1 items-center gap-2 py-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-3">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-secondary))]">
            <i className={cn('block h-2 w-2 rounded-full', FILL[f.hue])} aria-hidden="true" />
            {t(`addStaff.job.family.${f.family}`)}
          </span>
          <span className="flex flex-wrap gap-2">
            {f.jobs.map((j) => (
              <ChoiceChip key={j} on={value === j} hue={f.hue} icon={ICON[j]} disabled={disabled} onClick={() => onChange(j)}>
                {t(jobKey(j))}
              </ChoiceChip>
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}
