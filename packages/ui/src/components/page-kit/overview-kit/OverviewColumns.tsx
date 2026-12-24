/**
 * The Overview's two columns (rulebook 5.1, L-6): the area's day in the main
 * column and a 360px side column beside it on iPad and desktop. On phones the
 * side column follows the day in one column.
 */
import type { ReactNode } from 'react'
import { cn } from '../../../utils'

export interface OverviewColumnsProps {
  main: ReactNode
  side?: ReactNode
  /** Names the side column for assistive tech ("Not on the clock"). */
  sideLabel?: string
  className?: string
}

export function OverviewColumns({ main, side, sideLabel, className }: OverviewColumnsProps) {
  if (!side) return <div className={cn('min-w-0', className)}>{main}</div>
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)_360px] items-start gap-8 touch:gap-6 phone:grid-cols-1', className)}>
      <div className="min-w-0">{main}</div>
      <aside aria-label={sideLabel} className="flex min-w-0 flex-col gap-5.5 [&>*]:m-0">
        {side}
      </aside>
    </div>
  )
}
