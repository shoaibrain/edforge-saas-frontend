/**
 * The Shell kit's tonal pill: the quiet action beside a row that needs
 * someone (`.tonal`). A page's one filled button is not this.
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../../utils'

export interface OverviewPillProps {
  children: ReactNode
  href?: string
  onSelect?: () => void
  label?: string
  className?: string
}

const PILL =
  'inline-flex h-9 flex-none items-center whitespace-nowrap rounded-full bg-tint-soft px-3.5 text-sm font-semibold leading-5.5 text-tint-ink no-underline touch:h-11 touch:px-4.5 touch:text-phone-subhead touch:leading-5.5'

export function OverviewPill({ children, href, onSelect, label, className }: OverviewPillProps) {
  if (href) {
    return (
      <a
        href={href}
        aria-label={label}
        className={cn(PILL, focusRing, className)}
        onClick={onSelect ? (e) => { e.preventDefault(); onSelect() } : undefined}
      >
        {children}
      </a>
    )
  }
  return (
    <button type="button" aria-label={label} onClick={onSelect} className={cn(PILL, 'cursor-pointer border-0', focusRing, className)}>
      {children}
    </button>
  )
}
