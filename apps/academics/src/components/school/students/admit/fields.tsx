/** A labelled field and the step's two-up grid, as the admit screen draws them. */
import type { ReactNode } from 'react'
import { cn } from '@edforge/ui'

export function Field({ label, htmlFor, hint, error, full, children }: { label: string; htmlFor?: string; hint?: ReactNode; error?: string; full?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-1.5', full && 'md:col-span-2')}>
      <label htmlFor={htmlFor} className="text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]">
        {label}
      </label>
      {children}
      {error ? (
        <span role="alert" className="text-phone-footnote leading-4.5 text-[rgb(var(--state-danger-fg))]">{error}</span>
      ) : hint ? (
        <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{hint}</span>
      ) : null}
    </div>
  )
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div>
}
