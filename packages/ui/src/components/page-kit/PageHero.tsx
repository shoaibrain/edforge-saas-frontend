/**
 * A calm detail header (canvas `ap-hero`): back link, title, one subtitle
 * line, the state chip with one sentence, an optional five-step progress, and
 * on the right one primary action, secondary actions and a ⋯ menu. A blocked
 * primary stays visible, disabled, with the reason written beneath it.
 */
import { useId, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { cn, focusRing } from '../../utils'

export interface PageHeroStep {
  count: number
  /** 1-based. */
  current: number
  /** "Step 2 of 5: Scheduled" for screen readers. */
  ariaLabel: string
  /** "Step 2 of 5 · next: start the exam". */
  label: ReactNode
}

export interface PageHeroPrimary {
  label: string
  onClick: () => void
  disabled?: boolean
  /** Why it is disabled, shown under the button and in aria-describedby. */
  reason?: ReactNode
  busy?: boolean
}

export interface PageHeroProps {
  back?: { label: string; href?: string; onClick?: () => void }
  title: ReactNode
  subtitle?: ReactNode
  state?: { chip: ReactNode; sentence: ReactNode }
  steps?: PageHeroStep
  primary?: PageHeroPrimary
  secondary?: ReactNode
  menu?: ReactNode
  /** A line under the state, e.g. the teacher note. */
  note?: ReactNode
  className?: string
}

export function PageHero({ back, title, subtitle, state, steps, primary, secondary, menu, note, className }: PageHeroProps) {
  const reasonId = useId()
  return (
    <header className={cn('flex flex-wrap items-start gap-6 pb-2 pt-1', className)}>
      <div className="flex min-w-0 flex-1 basis-[32rem] flex-col gap-1.5">
        {back && (
          <a
            href={back.href ?? '#'}
            onClick={back.onClick ? (e) => { e.preventDefault(); back.onClick?.() } : undefined}
            className={cn('mb-1 inline-flex w-fit items-center gap-1.5 rounded-md text-sm font-medium text-[rgb(var(--text-secondary))] no-underline hover:text-[rgb(var(--text-primary))]', focusRing)}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {back.label}
          </a>
        )}
        <h1 className="m-0 text-3xl font-bold tracking-tight text-[rgb(var(--text-primary))] sm:text-4xl">{title}</h1>
        {subtitle && <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{subtitle}</p>}
        {state && (
          <p className="m-0 mt-1.5 flex flex-wrap items-center gap-2.5 text-lg font-medium text-[rgb(var(--text-primary))]">
            {state.chip}
            <span>{state.sentence}</span>
          </p>
        )}
        {steps && (
          <>
            <span role="img" aria-label={steps.ariaLabel} className="mt-1.5 grid max-w-md gap-1" style={{ gridTemplateColumns: `repeat(${steps.count}, minmax(0, 1fr))` }}>
              {Array.from({ length: steps.count }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    'h-1 rounded-sm',
                    i + 1 < steps.current ? 'bg-[rgb(var(--crayon-teal))]' : i + 1 === steps.current ? 'bg-[rgb(var(--crayon-violet))]' : 'bg-[rgb(var(--background-tertiary))]',
                  )}
                />
              ))}
            </span>
            <span className="text-xs text-[rgb(var(--text-tertiary))]">{steps.label}</span>
          </>
        )}
        {note && <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{note}</p>}
      </div>
      {(primary || secondary || menu) && (
        <div className="flex flex-wrap items-start justify-end gap-2">
          {secondary}
          {primary && (
            <span className="flex flex-col items-end gap-1">
              <button
                type="button"
                onClick={primary.onClick}
                disabled={primary.disabled || primary.busy}
                aria-busy={primary.busy || undefined}
                aria-describedby={primary.disabled && primary.reason ? reasonId : undefined}
                className={cn(
                  'h-11 rounded-xl bg-[rgb(var(--action-primary-bg))] px-5 text-base font-semibold text-[rgb(var(--action-primary-fg))] shadow-sm hover:bg-[rgb(var(--action-primary-bg-hover))] disabled:cursor-not-allowed disabled:opacity-50',
                  focusRing,
                )}
              >
                {primary.label}
              </button>
              {primary.disabled && primary.reason && (
                <span id={reasonId} className="max-w-xs text-right text-xs text-[rgb(var(--text-secondary))]">
                  {primary.reason}
                </span>
              )}
            </span>
          )}
          {menu}
        </div>
      )}
    </header>
  )
}
