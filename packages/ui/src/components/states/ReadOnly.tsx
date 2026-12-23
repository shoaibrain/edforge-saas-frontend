/**
 * The read-only treatment, as the kit draws it on a settings page: each value
 * is shown as text, not as a control (`setV` draws `<b>` instead of the value
 * chip), and one quiet line with a lock says who changes it (`.gf.set-ro`).
 * The dock carries no job for a read-only role; that is the dock's part.
 */
import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { cn } from '../../utils'

/** A value a read-only role sees: the words, bold, with no control around them. */
export function ReadOnlyValue({ children, className }: { children: ReactNode; className?: string }) {
  return <b className={className}>{children}</b>
}

export interface ReadOnlyLineProps {
  /** Who changes it: "An organization admin changes these. Ask Rachel Bennett." */
  children: ReactNode
  className?: string
}

/** The line under read-only values that says who can change them. */
export function ReadOnlyLine({ children, className }: ReadOnlyLineProps) {
  return (
    <p className={cn('ef-readonly', className)}>
      <Lock aria-hidden="true" />
      {children}
    </p>
  )
}
