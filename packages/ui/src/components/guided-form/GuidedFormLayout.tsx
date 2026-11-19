import type { ReactNode } from 'react'
import { cn } from '../../utils'

export interface GuidedFormLayoutProps {
  /** The numbered steps, usually inside the page's <form>. */
  children: ReactNode
  /** The summary rail, usually a <SummaryRail>. */
  rail: ReactNode
  className?: string
}

/**
 * GuidedFormLayout — numbered steps on the left, a 360px summary rail on the
 * right that stays in view while the steps scroll. Stacks below 1024px.
 */
export function GuidedFormLayout({ children, rail, className }: GuidedFormLayoutProps) {
  return (
    <div className={cn('grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]', className)}>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
      <div className="min-w-0 lg:sticky lg:top-4">{rail}</div>
    </div>
  )
}
