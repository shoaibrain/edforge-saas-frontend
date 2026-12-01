import { lateSeverity, type LateSeverity } from '@edforge/ui'

const TEXT: Record<LateSeverity, string> = {
  warning: 'text-[rgb(var(--state-warning-fg))]',
  danger: 'text-[rgb(var(--state-danger-fg))]',
}

/** Text colour for something this many days late: amber under 60 days, red from 60 (CL-03). */
export function lateText(days: number): string {
  return TEXT[lateSeverity(days)]
}
