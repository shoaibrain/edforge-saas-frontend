/**
 * The step card Add staff draws and the shared Task kit has no shape for: a
 * number or tick, folded to one line with Change. Used by AddStaffPage only.
 */
import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn, focusRing } from '@edforge/ui'

export function Step({
  id,
  n,
  title,
  done = false,
  folded,
  trail = false,
  children,
  onEnter,
}: {
  id: string
  n: number
  title: string
  done?: boolean
  /** Answered and closed: the answer and the way back in. */
  folded?: { value: string; change: string; changeLabel: string; onChange: () => void }
  /** The step ends on a field, which keeps its space below. */
  trail?: boolean
  children?: ReactNode
  /** The person has moved into this step. */
  onEnter?: () => void
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      onFocus={onEnter}
      onPointerDown={onEnter}
      className={cn('rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-5', folded ? 'py-3.5' : trail ? 'pt-5 pb-9' : 'py-5')}
    >
      <div className={cn('flex items-center gap-3', folded ? 'flex-wrap md:flex-nowrap' : 'mb-4')}>
        <span
          aria-hidden="true"
          className={cn(
            'grid h-7 w-7 flex-none place-items-center rounded-full text-sm leading-5.5 font-semibold',
            done || folded ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
          )}
        >
          {done || folded ? <Check className="h-5 w-5" strokeWidth={1.75} /> : n}
        </span>
        <h3 id={`${id}-title`} className="m-0 min-w-0 flex-1 text-phone-body leading-6 font-semibold text-[rgb(var(--text-primary))]">
          {title}
        </h3>
        {folded ? (
          <>
            <span className="order-last w-full pl-10 text-sm leading-5.5 text-[rgb(var(--text-secondary))] md:order-none md:w-auto md:pl-0">{folded.value}</span>
            <button
              type="button"
              aria-label={folded.changeLabel}
              onClick={folded.onChange}
              // Drawn 32px high on a phone, 40 elsewhere; a finger gets 44.
              className={cn('ef-press relative inline-flex min-h-8 items-center rounded-[var(--radius-md)] border-0 bg-transparent px-4 text-sm leading-5.5 font-semibold text-[rgb(var(--tint))] md:min-h-10 touch:after:absolute touch:after:inset-x-0 touch:after:top-1/2 touch:after:h-11 touch:after:-translate-y-1/2', focusRing)}
            >
              {folded.change}
            </button>
          </>
        ) : null}
      </div>
      {folded ? null : children}
    </section>
  )
}

/** A step not yet reached says what comes before it. */
export function StepWaits({ children }: { children: ReactNode }) {
  return <p className="m-0 mb-[13px] text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{children}</p>
}
