/** The counter's own small pieces: a group of rows, a section's name and a failed read. */
import type { HTMLAttributes, ReactNode } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { cn, focusRingInset } from '@edforge/ui'
import { useCounterWords } from './words'

export function Group({ className, children, ...props }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={cn('ef-group ct-group', className)} {...props}>
      {children}
    </div>
  )
}

export function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="ct-gh">
      <h2>{title}</h2>
      {children}
    </div>
  )
}

interface RowProps {
  lead?: ReactNode
  title: ReactNode
  sub?: ReactNode
  trailing?: ReactNode
  onPress?: () => void
  /** A row that opens a recorded payment's receipt is a link. */
  receipt?: string
}

export function Row({ lead, title, sub, trailing, onPress, receipt }: RowProps) {
  const inside = (
    <>
      {lead}
      <span className="ct-main" data-clarity-mask="true">
        <span className="ct-title">{title}</span>
        {sub ? <span className="ct-sub">{sub}</span> : null}
      </span>
      {trailing ? (
        <span className="ct-val" data-clarity-mask="true">
          {trailing}
        </span>
      ) : null}
    </>
  )
  const className = cn('ef-press ct-row', focusRingInset)
  return receipt ? (
    <Link to="/payments/$paymentId/receipt" params={{ paymentId: receipt }} className={className}>
      {inside}
    </Link>
  ) : (
    <button type="button" onClick={onPress} className={className}>
      {inside}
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
