/**
 * The line under the title: the period shown, then where it sits in the
 * school year ("February 8 to 12, 2027 · Week 9 of winter term"), and an
 * optional live count. On a phone the two parts stack and the count goes.
 *
 * The prototype draws the date as a button whose dialog is not drawn yet
 * (ruling 20:38), so until `onOpen` is given the line is text, not a dead button.
 */
import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn, focusRing } from '../../../utils'

export interface TimeDateLineProps {
  period: ReactNode
  /** Where the period sits ("Week 9 of winter term"); left off when the school hasn't said. */
  place?: ReactNode
  count?: ReactNode
  onOpen?: () => void
  className?: string
}

export function TimeDateLine({ period, place, count, onOpen, className }: TimeDateLineProps) {
  const inner = (
    <>
      {period}{' '}
      {place != null && (
        <span className="text-text-tertiary phone:block phone:text-phone-footnote phone:leading-4.5">
          <i className="not-italic phone:hidden">· </i>
          {place}
        </span>
      )}
      {onOpen && <ChevronDown aria-hidden="true" strokeWidth={2} className="h-4.5 w-4.5 text-text-secondary phone:hidden" />}
    </>
  )
  const look = 'inline-flex items-center gap-1.5 rounded-lg py-0.5 pr-1.5 text-sm leading-5 text-text-primary phone:block phone:p-0 phone:text-left phone:text-phone-subhead phone:leading-5'
  return (
    <span className={cn('flex flex-wrap items-center gap-2.5', className)}>
      {onOpen ? (
        <button type="button" aria-haspopup="dialog" onClick={onOpen} className={cn(look, 'cursor-pointer border-0 bg-transparent', focusRing)}>
          {inner}
        </button>
      ) : (
        <span className={cn(look, 'inline')}>{inner}</span>
      )}
      {count != null && (
        <span aria-live="polite" className="text-phone-footnote leading-4.5 text-text-secondary phone:hidden">
          {count}
        </span>
      )}
    </span>
  )
}
