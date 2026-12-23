/**
 * The round job chip (`.ef-job`, I-9): a usual job with its glyph, in a row
 * under Today's lead or in Search before typing. Opens exactly the job it
 * names (TD-1).
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../../utils'

export interface OverviewJobProps {
  icon: ReactNode
  children: ReactNode
  href?: string
  onSelect?: () => void
  className?: string
}

const JOB = cn(
  'relative inline-flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border-0 bg-background-tertiary pl-3 pr-3.5 text-sm font-medium text-text-primary no-underline',
  'transition-[background-color,color,transform] duration-150 hover:bg-tint-soft hover:text-tint-ink active:scale-[0.96] motion-reduce:transition-colors motion-reduce:active:scale-100',
  'after:absolute after:inset-x-0 after:-inset-y-1 after:content-[""] [&_svg]:h-5 [&_svg]:w-5 [&_svg]:flex-none',
)

export function OverviewJob({ icon, children, href, onSelect, className }: OverviewJobProps) {
  const inner = <>{icon}{children}</>
  if (href) {
    return (
      <a href={href} className={cn(JOB, focusRing, className)} onClick={onSelect ? (e) => { e.preventDefault(); onSelect() } : undefined}>
        {inner}
      </a>
    )
  }
  return <button type="button" onClick={onSelect} className={cn(JOB, focusRing, className)}>{inner}</button>
}
