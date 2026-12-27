/**
 * The round job chip (`.ef-job`, I-9): a usual job with its glyph, under
 * Today's lead, in Search before typing, wherever a place offers its usual
 * jobs. It opens exactly the job it names (TD-1). 36px, or 44px on touch.
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../utils'

export interface JobChipProps {
  /** The id of the sentence that says why the job is off. */
  disabledReasonId?: string
  icon: ReactNode
  children: ReactNode
  href?: string
  /** The name read aloud, where the chip's words alone don't say which ("Call Ruth Brooks"). */
  label?: string
  onSelect?: () => void
  className?: string
}

const JOB = cn(
  'relative inline-flex h-9 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border-0 bg-background-tertiary pl-3 pr-3.5 text-sm font-medium leading-5.5 text-text-primary no-underline',
  'touch:h-11 touch:pl-3.5 touch:pr-4 touch:text-phone-subhead touch:leading-5.5',
  /* allow-arbitrary-spacing: kit/bundle.css .ef-job eases colour out and the press on the spring, so each property names its own curve */
  '[transition:background-color_var(--duration-fast)_var(--ease-out),color_var(--duration-fast)_var(--ease-out),transform_var(--duration-fast)_var(--ease-spring)]',
  'hover:bg-tint-soft hover:text-tint-ink active:scale-[0.96]',
  /* allow-arbitrary-spacing: under Reduce Motion only the colour changes (bundle.css) */
  'motion-reduce:[transition:background-color_var(--duration-fast)_var(--ease-out)] motion-reduce:active:scale-100',
  'after:absolute after:inset-x-0 after:-inset-y-1 after:content-[""] [&_svg]:h-5 [&_svg]:w-5 [&_svg]:flex-none',
)

export function JobChip({ icon, children, href, label, onSelect, className, disabledReasonId }: JobChipProps) {
  const inner = (
    <>
      {icon}
      {children}
    </>
  )
  // Off, with the sentence that says why: the chip stays reachable by keyboard.
  if (disabledReasonId) {
    return (
      <button type="button" aria-label={label} aria-disabled="true" aria-describedby={disabledReasonId} className={cn(JOB, focusRing, 'opacity-50', className)}>
        {inner}
      </button>
    )
  }
  if (href) {
    return (
      <a href={href} aria-label={label} className={cn(JOB, focusRing, className)} onClick={onSelect ? (e) => { e.preventDefault(); onSelect() } : undefined}>
        {inner}
      </a>
    )
  }
  return (
    <button type="button" aria-label={label} onClick={onSelect} className={cn(JOB, focusRing, className)}>
      {inner}
    </button>
  )
}
