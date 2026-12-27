/**
 * An empty list keeps its real shape across the width (P-9, L-6): its column
 * heads and three faint rows, with the empty block inside. On a phone only
 * the block shows.
 */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'

export interface EmptyListShapeProps {
  /** The list's column heads, already translated; the first is the wide one. */
  columns: string[]
  /** Accessible name of the region; "Nothing here yet" by default. */
  label?: string
  /** Words in the first column of the faint rows, three or one per name ("Nursery", "Grade 1", "Grade 2"); faint bars when absent. */
  leads?: string[]
  /** The EmptyState (size="inline"). */
  children: ReactNode
  className?: string
}

const FAINT = ['62%', '48%', '55%']

export function EmptyListShape({ columns, label, leads, children, className }: EmptyListShapeProps) {
  const { t } = useTranslation('common')
  const template = { gridTemplateColumns: `minmax(0,2fr) ${columns.slice(1).map(() => 'minmax(0,1fr)').join(' ')}` }
  return (
    <section
      aria-label={label ?? t('states.emptyRegion', { defaultValue: 'Nothing here yet' })}
      data-surface=""
      className={cn(
        'overflow-hidden rounded-[var(--radius-lg)] pb-2 sm:bg-[rgb(var(--background-secondary))] sm:shadow-[var(--shadow-raised)]',
        className,
      )}
    >
      <div
        className="hidden min-h-11 items-center gap-4 border-b-[0.5px] border-[rgb(var(--separator))] px-5 text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))] sm:grid"
        style={template}
      >
        {columns.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div aria-hidden="true" className="hidden sm:block">
        {Array.from({ length: Math.max(FAINT.length, leads?.length ?? 0) }, (_, i) => FAINT[i % FAINT.length]).map((w, i) => (
          <div key={i} className="grid min-h-13 items-center gap-4 border-b-[0.5px] border-[rgb(var(--separator))] px-5" style={template}>
            {leads?.[i] ? (
              <span className="truncate text-phone-subhead leading-5 text-[rgb(var(--text-secondary))]">{leads[i]}</span>
            ) : (
              <i className="block h-2.5 rounded-[5px] bg-[rgb(var(--background-tertiary))]" style={{ width: w }} />
            )}
            {columns.slice(1).map((c) => (
              <i key={c} className="block h-2.5 w-[56%] rounded-[5px] bg-[rgb(var(--background-tertiary))]" />
            ))}
          </div>
        ))}
      </div>
      {children}
    </section>
  )
}
