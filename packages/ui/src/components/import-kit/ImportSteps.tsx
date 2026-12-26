import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { useImportNumber } from './number'
import { useImportSteps, type ImportStep } from './steps'

export interface ImportStepsProps {
  /** Bring, Match, Check, Add by default; a flow may rename one ("Read" for a photo). */
  steps?: readonly ImportStep[]
  /** The step in progress; `null` once every step is done. */
  current: string | null
  /** `compact` is the phone's bar and "Check · step 3 of 4". Follows the breakpoint by default. */
  variant?: 'row' | 'compact'
  className?: string
}

export function ImportSteps({ steps, current, variant, className }: ImportStepsProps) {
  const { t } = useTranslation('common')
  const fallback = useImportSteps()
  const list = steps ?? fallback
  const n = useImportNumber()
  const breakpoint = useBreakpoint()
  const at = current === null ? list.length : list.findIndex((s) => s.id === current)
  const compact = (variant ?? (breakpoint === 'phone' ? 'compact' : 'row')) === 'compact'
  const label = t('importKit.stage')

  if (compact) {
    const shown = list[Math.min(at, list.length - 1)]
    return (
      <div role="group" aria-label={label} className={cn('flex flex-col gap-1', className)}>
        <span aria-hidden="true" className="flex gap-0.75">
          {list.map((s, i) => (
            <i
              key={s.id}
              data-on={i <= at || undefined}
              className={cn('h-1.5 flex-1 rounded-full', i <= at ? 'bg-[rgb(var(--text-secondary))]' : 'bg-[rgb(var(--track))]')}
            />
          ))}
        </span>
        <span className="text-phone-footnote leading-4.5">
          <b className="font-semibold text-[rgb(var(--text-primary))]">{current === null ? t('importKit.stepsFinished') : shown?.label}</b>{' '}
          <span className="text-[rgb(var(--text-secondary))]">
            ·{' '}
            {current === null
              ? t('importKit.allSteps', { total: n(list.length) })
              : t('importKit.stepOf', {
                  n: n(Math.min(at, list.length - 1) + 1),
                  total: n(list.length),
                })}
          </span>
        </span>
      </div>
    )
  }

  return (
    <ol aria-label={label} className={cn('m-0 flex list-none flex-wrap items-center gap-1.5 p-0', className)}>
      {list.map((s, i) => {
        const state = i < at ? 'done' : i === at ? 'current' : 'later'
        return (
          <li
            key={s.id}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
            className={cn(
              'flex items-center gap-1.5 text-sm leading-5.5',
              state === 'done' && 'text-[rgb(var(--text-secondary))]',
              state === 'current' && 'font-semibold text-[rgb(var(--text-primary))]',
              state === 'later' && 'text-[rgb(var(--text-tertiary))]',
            )}
          >
            {i > 0 && <span aria-hidden="true" className="me-0 h-[1.5px] w-5 bg-[rgb(var(--separator))]" />}
            <span
              aria-hidden="true"
              className={cn(
                'grid h-5 w-5 shrink-0 place-items-center rounded-full',
                state === 'done' && 'bg-[rgb(var(--text-secondary))] text-[rgb(var(--background-secondary))]',
                state === 'current' && 'border-2 border-[rgb(var(--text-primary))]',
                state === 'later' && 'border-[1.5px] border-[rgb(var(--text-tertiary))]',
              )}
            >
              {state === 'done' && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            {s.label}
            {state === 'done' && <span className="sr-only">{`, ${t('importKit.stepDone')}`}</span>}
          </li>
        )
      })}
    </ol>
  )
}
