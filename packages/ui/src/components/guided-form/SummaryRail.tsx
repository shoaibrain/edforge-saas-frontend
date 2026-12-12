import type { ReactNode } from 'react'
import { cn } from '../../utils'

export interface SummaryRailProps {
  /** Accessible name of the rail, e.g. "Summary". */
  label: string
  /** Small caps line above the title, e.g. "New course". */
  eyebrow?: string
  title?: ReactNode
  /** A picture beside the eyebrow and title, e.g. a 60px icon tile. */
  hero?: ReactNode
  /** Live preview under the title (chips, one-line facts). */
  preview?: ReactNode
  checksTitle?: string
  /** Usually a <CheckList>. */
  checks?: ReactNode
  changesTitle?: string
  /** Usually a <ChangeDiff> on edit pages. */
  changes?: ReactNode
  recordTitle?: string
  /** Usually a <SummaryRecord>, e.g. the Ed-Fi record. */
  record?: ReactNode
  /** Save and cancel. */
  actions?: ReactNode
  /** `tint`: the actions sit on a soft tint band, as the setup forms have them. @default 'neutral' */
  actionsTone?: 'neutral' | 'tint'
  footnote?: ReactNode
  className?: string
}

function Block({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="border-b border-[rgb(var(--border-secondary))] px-4 py-4 last:border-b-0">
      {title && <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{title}</h3>}
      {children}
    </div>
  )
}

/**
 * SummaryRail — the right-hand rail of a guided form: what is being made,
 * the rule checks, what changes (on edit), the record it produces, then the
 * actions. Every block is optional.
 */
export function SummaryRail({
  label,
  eyebrow,
  title,
  hero,
  preview,
  checksTitle,
  checks,
  changesTitle,
  changes,
  recordTitle,
  record,
  actions,
  actionsTone = 'neutral',
  footnote,
  className,
}: SummaryRailProps) {
  return (
    <aside
      aria-label={label}
      className={cn(
        'overflow-hidden rounded-xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))]',
        className,
      )}
    >
      {(eyebrow || title || preview) && (
        <div className="border-b border-[rgb(var(--border-secondary))] px-4 py-4">
          <div className="flex items-center gap-3.5">
            {hero}
            <div className="min-w-0">
              {eyebrow && <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{eyebrow}</p>}
              {title && <p className="mt-1 text-lg font-semibold leading-snug text-[rgb(var(--text-primary))]">{title}</p>}
            </div>
          </div>
          {preview && <div className="mt-2.5 flex flex-col gap-2">{preview}</div>}
        </div>
      )}
      {checks && <Block title={checksTitle}>{checks}</Block>}
      {changes && <Block title={changesTitle}>{changes}</Block>}
      {record && <Block title={recordTitle}>{record}</Block>}
      {(actions || footnote) && (
        <div
          className={cn(
            'flex flex-col gap-2 px-4 py-4',
            actionsTone === 'tint'
              ? 'border-t border-[rgb(var(--tint)/0.2)] bg-[rgb(var(--tint-soft)/0.5)]'
              : 'bg-[rgb(var(--background-tertiary)/0.5)]',
          )}
        >
          {actions}
          {footnote && <p className="text-center text-xs text-[rgb(var(--text-tertiary))]">{footnote}</p>}
        </div>
      )}
    </aside>
  )
}

export interface SummaryRecordProps {
  rows: Array<{ term: string; value: ReactNode }>
  className?: string
}

/** SummaryRecord — term/value pairs, terms in mono (field names such as Ed-Fi's). */
export function SummaryRecord({ rows, className }: SummaryRecordProps) {
  return (
    <dl className={cn('grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs', className)}>
      {rows.map((row) => (
        <div key={row.term} className="contents">
          <dt className="font-mono text-[rgb(var(--text-tertiary))]">{row.term}</dt>
          <dd className="break-words text-right font-medium text-[rgb(var(--text-primary))]">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
