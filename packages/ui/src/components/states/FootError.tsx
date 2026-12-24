import { CircleAlert } from 'lucide-react'
import { cn } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'

export interface FootErrorProps {
  /** What didn't happen, in bold: "Couldn't add it." */
  what: string
  /** What that means: "Nothing was saved." */
  rest?: string
  className?: string
}

/**
 * A failed save in a sheet's or panel's foot, said above its button (FR-4; kit shell.css .panel-f
 * .sum.sum-bad). The button under it retries. On a phone the line sits on glass.
 */
export function FootError({ what, rest, className }: FootErrorProps) {
  const phone = useIsPhone()
  return (
    <p className={cn('ef-foot-bad', phone && 'ef-glass', className)} role="alert">
      <CircleAlert aria-hidden="true" />
      <span>
        <b>{what}</b>
        {rest ? <> {rest}</> : null}
      </span>
    </p>
  )
}
