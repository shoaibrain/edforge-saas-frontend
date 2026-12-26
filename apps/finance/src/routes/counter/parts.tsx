/** The counter's own small pieces: a card, its rows, a section's name and a failed read. */
import type { HTMLAttributes, ReactNode } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { cn, focusRingInset } from '@edforge/ui'
import { useCounterWords } from './words'

export function Card({ className, children, ...props }: HTMLAttributes<HTMLElement> & { children: ReactNode }) {
  return (
    <section className={cn('overflow-hidden rounded-[12px] bg-[rgb(var(--background-secondary))]', className)} {...props}>
      {children}
    </section>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mx-1 mt-5.5 mb-2 font-display text-lg leading-[1.45] font-semibold tracking-normal text-[rgb(var(--text-primary))]">{children}</h2>
}

interface RowProps {
  lead?: ReactNode
  title: ReactNode
  sub?: ReactNode
  trailing?: ReactNode
  onPress: () => void
}

export function Row({ lead, title, sub, trailing, onPress }: RowProps) {
  return (
    <button
      type="button"
      data-row-id=""
      onClick={onPress}
      className={cn('ef-press relative flex w-full items-center gap-3 px-4 py-2 text-left before:absolute before:top-0 before:right-0 before:left-16 before:h-px before:bg-[rgb(var(--separator))] first:before:hidden', focusRingInset)}
    >
      {lead}
      <span className="min-w-0 flex-1" data-clarity-mask="true">
        <span className="block break-words text-base leading-[1.4] font-medium text-[rgb(var(--text-primary))]">{title}</span>
        {sub ? <span className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'block text-[13px] leading-[1.4] text-[rgb(var(--text-secondary))]'}>{sub}</span> : null}
      </span>
      {trailing ? (
        <span className={/* allow-arbitrary-spacing: the counter's drawn sizes */ 'text-[13px] leading-[1.4] tabular-nums text-[rgb(var(--text-primary))]'} data-clarity-mask="true">
          {trailing}
        </span>
      ) : null}
    </button>
  )
}

export function ReadFailed({ message, onRetry }: { message: ReactNode; onRetry: () => void }) {
  const { k } = useCounterWords()
  return (
    <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--state-danger-bg))] px-3.5 py-3 text-sm">
      <AlertCircle aria-hidden="true" className="mt-0.5 h-4.5 w-4.5 flex-none text-[rgb(var(--state-danger-fg))]" />
      <p className="m-0 flex-1 text-[rgb(var(--text-primary))]">{message}</p>
      <button type="button" onClick={onRetry} className="ef-press inline-flex min-h-9 items-center gap-1.5 font-semibold text-[rgb(var(--tint))]">
        <RefreshCw aria-hidden="true" className="h-4 w-4" />
        {k('tryAgain')}
      </button>
    </div>
  )
}
