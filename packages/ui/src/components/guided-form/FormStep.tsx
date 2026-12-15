import { useId, type HTMLAttributes, type ReactNode } from 'react'
import { Check, type LucideIcon } from 'lucide-react'
import { cn } from '../../utils'
import { GUIDED_ACCENT, type GuidedAccent } from './accent'
import type { CrayonHue } from '../hig/tones'
import { IconChip } from '../hig/IconChip'

export type FormStepState = 'idle' | 'done' | 'error'

export interface FormStepProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  number: number
  title: ReactNode
  /** One line under the title saying what the step is for. */
  description?: ReactNode
  /** idle (accent number), done (check), error (red number). */
  state?: FormStepState
  /** Shown beside the title, e.g. "optional". */
  optionalLabel?: string
  accent?: GuidedAccent
  /** An icon in a filled, rounded chip (iOS Settings style) in place of the number. */
  icon?: LucideIcon
  /** The chip's colour when `icon` is set. */
  iconHue?: CrayonHue
  /** Read by screen readers after the title, since the badge is colour and shape only. */
  stateLabels?: { done: string; error: string }
  /** The word on the collapsed header's button. */
  editLabel?: string
  headingLevel?: 2 | 3
  /** One step at a time: the body is hidden (still mounted) and `summary` shows the answer; the header opens the step. */
  collapsed?: boolean
  summary?: ReactNode
  onOpen?: () => void
  children: ReactNode
}

const DEFAULT_STATE_LABELS = { done: 'Complete', error: 'Needs a fix' }

/**
 * FormStep — one numbered section of a guided form: a card with a numbered
 * badge, title and one-line help, then the step's fields.
 */
export function FormStep({
  number,
  title,
  description,
  state = 'idle',
  optionalLabel,
  accent = 'teal',
  icon: Icon,
  iconHue = 'teal',
  stateLabels = DEFAULT_STATE_LABELS,
  editLabel = 'Change',
  headingLevel = 2,
  collapsed = false,
  summary,
  onOpen,
  children,
  className,
  ...rest
}: FormStepProps) {
  const titleId = useId()
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  const stateLabel = state === 'done' ? stateLabels.done : state === 'error' ? stateLabels.error : undefined

  return (
    <section
      aria-labelledby={titleId}
      data-state={state}
      className={cn(
        'rounded-2xl border bg-[rgb(var(--background-secondary))]',
        state === 'error'
          ? 'border-[rgb(var(--state-danger-border)/0.55)]'
          : 'border-[rgb(var(--border-primary)/0.35)]',
        className,
      )}
      {...rest}
    >
      <div
        className={cn('flex items-start gap-3 px-5 pb-3.5 pt-4', !collapsed && 'border-b border-[rgb(var(--border-secondary))]')}
      >
        {Icon && state === 'idle' ? (
          <IconChip icon={Icon} tone={iconHue} />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'mt-px grid h-7 w-7 flex-none place-items-center rounded-full text-sm font-bold tabular-nums',
              state === 'done' && 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
              state === 'error' && 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
              state === 'idle' && GUIDED_ACCENT[accent].badge,
            )}
          >
            {state === 'done' ? <Check className="h-4 w-4" strokeWidth={2.5} /> : number}
          </span>
        )}
        <div className="min-w-0">
          <Heading id={titleId} className="text-lg font-semibold leading-snug text-[rgb(var(--text-primary))]">
            {title}
            {optionalLabel && (
              <span className="ml-2 text-xs font-medium text-[rgb(var(--text-tertiary))]">{optionalLabel}</span>
            )}
            {stateLabel && <span className="sr-only">, {stateLabel}</span>}
          </Heading>
          {collapsed && summary ? (
            <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{summary}</p>
          ) : (
            description && <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{description}</p>
          )}
        </div>
        {collapsed && onOpen && (
          <button type="button" onClick={onOpen} className="ml-auto min-h-11 flex-none rounded-full px-3 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
            {editLabel}
          </button>
        )}
      </div>
      <div hidden={collapsed} className="flex flex-col gap-4 px-5 pb-5 pt-4">{children}</div>
    </section>
  )
}
