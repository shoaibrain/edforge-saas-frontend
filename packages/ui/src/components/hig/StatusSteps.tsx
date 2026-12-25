/**
 * StatusSteps — where a record is in its workflow (#717 F0b): done steps carry
 * a check, the current step its number on the area mark, later steps stay
 * neutral. Columns share the width but none is narrower than its longest word, so
 * a word never breaks mid-way; only very large text on a narrow phone scrolls.
 */
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { localDigits } from '@edforge/date-utils'
import { cn } from '../../utils'
import { markColor, type AreaTone } from './tones'

export interface StatusStepsProps {
  steps: readonly { id: string; label: string }[]
  /** Id of the step the record is on now. */
  current: string
  /** Ids of finished steps. Defaults to every step before `current`. */
  done?: readonly string[]
  /** @default 'academics' */
  tone?: AreaTone
  'aria-label': string
  className?: string
}

export function StatusSteps({ steps, current, done, tone, 'aria-label': ariaLabel, className }: StatusStepsProps) {
  const { t, i18n } = useTranslation('common')
  const currentIndex = steps.findIndex((s) => s.id === current)
  const isDone = (id: string, i: number) =>
    id !== current && (done ? done.includes(id) : currentIndex >= 0 && i < currentIndex)
  const doneText = t('hig.stepDone', { defaultValue: 'done' })

  return (
    <ol
      aria-label={ariaLabel}
      className={cn('m-0 grid list-none overflow-x-auto p-0', className)}
      style={{ gridTemplateColumns: `repeat(${Math.max(steps.length, 1)}, minmax(min-content, 1fr))` }}
    >
      {steps.map((step, i) => {
        const state = step.id === current ? 'current' : isDone(step.id, i) ? 'done' : 'later'
        return (
          <li
            key={step.id}
            aria-current={state === 'current' ? 'step' : undefined}
            data-state={state}
            className="relative flex flex-col items-center gap-1.5 px-0.5 text-center"
          >
            {i > 0 && (
              <span
                aria-hidden="true"
                className="absolute end-[calc(50%+14px)] start-[calc(-50%+14px)] top-3.5 h-0.5 rounded-full bg-[rgb(var(--separator))]"
              />
            )}
            <span
              aria-hidden="true"
              data-badge=""
              className={cn(
                'relative grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold',
                state === 'done' && 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
                // guardrail-allow style/colour-literal: white numeral on the saturated area mark
                state === 'current' && /* allow-hardcoded-color: white numeral on the saturated area mark */ 'text-white',
                state === 'later' && 'bg-[rgb(var(--track))] text-[rgb(var(--text-secondary))]',
              )}
              style={state === 'current' ? { backgroundColor: markColor(tone ?? 'academics') } : undefined}
            >
              {state === 'done' ? <Check className="h-4 w-4" strokeWidth={3} /> : localDigits(i + 1, i18n.language)}
            </span>
            <span
              className={cn(
                'line-clamp-2 w-full text-xs leading-tight',
                state === 'current' ? 'font-semibold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))]',
              )}
            >
              {step.label}
              {state === 'done' && <span className="sr-only">{`, ${doneText}`}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
