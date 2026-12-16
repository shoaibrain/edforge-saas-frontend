import type { MouseEvent, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../utils'

export interface ViewInLinkProps {
  /** A real href, so long-press and new tabs work. */
  href: string
  /** The in-app navigation on a plain click (the router's push). */
  onPress?: () => void
  /** e.g. "View in Attendance". */
  children: ReactNode
  className?: string
}

/** A section's closing link to its area's full page, at a 44px tap height. */
export function ViewInLink({ href, onPress, children, className }: ViewInLinkProps) {
  const onClick = onPress
    ? (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        onPress()
      }
    : undefined
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-[rgb(var(--tint-ink))] no-underline hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
        className,
      )}
    >
      {children}
      <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </a>
  )
}
