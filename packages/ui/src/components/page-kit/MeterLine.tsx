/**
 * One progress line (canvas `fx-mini`/`fx-progress`): a label, a share bar
 * and its figure, e.g. "Mathematics ▇▇▇░░ 41 / 64".
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'
import { StackBar, type StackPart } from './Pulse'

export function MeterLine({ label, parts, value, ariaLabel, className }: { label: ReactNode; parts: readonly StackPart[]; value: ReactNode; ariaLabel: string; className?: string }) {
  return (
    <div className={cn('grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-2.5 text-sm text-[rgb(var(--text-primary))]', className)}>
      <span className="truncate">{label}</span>
      <StackBar parts={parts} label={ariaLabel} />
      <small className="whitespace-nowrap text-right text-xs tabular-nums text-[rgb(var(--text-secondary))]">{value}</small>
    </div>
  )
}
