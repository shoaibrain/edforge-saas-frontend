/**
 * The four school setup steps (School year, Grades and classes, School day,
 * Rooms) and the desktop step bar every setup page shows at its top. Each
 * step shows its state: a check when ready, "!" when something needs a look,
 * its number when not started.
 */

import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn, focusRing } from '@edforge/ui'
import { SETUP_STEPS, type SetupStatus, type SetupStepId, type SetupStepState } from './setup-steps'

export interface SetupStepsProps {
  /** The step this page is; none on the hub. */
  active?: SetupStepId
  /** A step left out shows its number with no state: a page that doesn't read a step's data doesn't guess it. */
  status: Partial<SetupStatus>
  className?: string
}

function StepDot({ n, state }: { n: string; state: SetupStepState | undefined }) {
  const base = 'grid h-5.5 w-5.5 flex-none place-items-center rounded-full text-xs'
  if (state === 'done') {
    return (
      <span aria-hidden="true" className={cn(base, 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]')}>
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
      </span>
    )
  }
  if (state === 'check') {
    return (
      <span aria-hidden="true" className={cn(base, 'bg-[rgb(var(--state-warning-bg))] font-extrabold text-[rgb(var(--state-warning-fg))]')}>
        !
      </span>
    )
  }
  return (
    <span aria-hidden="true" className={cn(base, 'border-[1.5px] border-[rgb(var(--border-primary))] font-bold text-[rgb(var(--text-secondary))]')}>
      {n}
    </span>
  )
}

export function SetupSteps({ active, status, className }: SetupStepsProps) {
  const { t, i18n } = useTranslation('scheduling')
  return (
    <nav aria-label={t('setup.stepsLabel')} className={cn('flex flex-wrap gap-1 rounded-xl bg-[rgb(var(--background-tertiary))] p-1', className)}>
      {SETUP_STEPS.map((step, i) => {
        const current = step.id === active
        const state = status[step.id]
        return (
          <Link
            key={step.id}
            to={step.href}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'flex min-h-10 min-w-0 flex-[1_1_9rem] items-center gap-2 rounded-[9px] px-3 py-1 text-sm text-[rgb(var(--text-primary))]',
              focusRing,
              current && 'bg-[rgb(var(--background-secondary))] font-semibold shadow-sm',
            )}
          >
            <StepDot n={localDigits(String(i + 1), i18n.language)} state={state} />
            <span className="min-w-0 leading-tight">{t(`setup.steps.${step.id}`)}</span>
            {state && <span className="sr-only">{`, ${t(`setup.state.${state}`)}`}</span>}
          </Link>
        )
      })}
    </nav>
  )
}
