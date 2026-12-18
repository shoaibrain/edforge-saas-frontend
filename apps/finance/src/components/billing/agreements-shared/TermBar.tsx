/**
 * An agreement's term drawn on the school year: a track for the year, the
 * term's span (gold in force, orange ending soon, striped draft, grey ended)
 * and today as a line. The list, the term map and the agreement page share it.
 */
import { cn } from '@edforge/ui'
import type { TermOnYear } from '../../../lib/finance'

import type { TermTone } from './term-tone'

const SPAN: Record<TermTone, string> = {
  in_force: 'bg-[rgb(var(--state-warning-mark))]',
  ending: 'bg-[rgb(var(--state-warning-mark))]',
  draft: 'bg-[repeating-linear-gradient(135deg,rgb(var(--state-warning-mark))_0_4px,rgb(var(--state-warning-bg))_4px_8px)]',
  ended: 'bg-[rgb(var(--text-tertiary)/0.45)]',
}

export interface TermBarProps {
  term: TermOnYear
  tone: TermTone
  label: string
  size?: 'sm' | 'lg'
  className?: string
}

export function TermBar({ term, tone, label, size = 'sm', className }: TermBarProps) {
  return (
    <span role="img" aria-label={label} className={cn('relative block rounded-full bg-[rgb(var(--background-tertiary))]', size === 'sm' ? 'h-2' : 'h-3.5', className)}>
      <span className={cn('absolute inset-y-0 rounded-full', SPAN[tone])} style={{ left: `${term.left}%`, width: `${term.width}%` }} />
      {term.today !== null && <span className="absolute -inset-y-1 w-0.5 rounded bg-[rgb(var(--text-primary))]" style={{ left: `${term.today}%` }} />}
    </span>
  )
}
