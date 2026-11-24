/**
 * What happened to a record, newest first: a coloured dot per kind of event,
 * a line saying what happened, an optional detail (a reason, a before/after
 * change) and when. Older entries load on "Show older".
 */
import type { ReactNode } from 'react'
import { cn } from '../../utils'
import { Button } from '../Button'

export type ActivityTone = 'teal' | 'blue' | 'violet' | 'gold' | 'orange' | 'red' | 'muted'

export interface ActivityItem {
  id: string
  /** The sort of event (e.g. `sign_in`), kept on the row as `data-kind`. */
  kind: string
  tone: ActivityTone
  title: ReactNode
  when: ReactNode
  detail?: ReactNode
}

export interface ActivityTimelineProps {
  /** Accessible name of the list. */
  label: string
  items: readonly ActivityItem[]
  /** Shown when there is nothing to list and nothing older to load. */
  empty: ReactNode
  hasMore?: boolean
  onShowOlder?: () => void
  loadingOlder?: boolean
  showOlderLabel: string
  /** A line under the list, such as a note that some entries could not be read. */
  notice?: ReactNode
  className?: string
}

const DOT: Record<ActivityTone, string> = {
  teal: 'bg-[rgb(var(--crayon-teal))]',
  blue: 'bg-[rgb(var(--crayon-blue))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  red: 'bg-[rgb(var(--crayon-red))]',
  muted: 'bg-[rgb(var(--text-tertiary))]',
}

export function ActivityTimeline({ label, items, empty, hasMore = false, onShowOlder, loadingOlder = false, showOlderLabel, notice, className }: ActivityTimelineProps) {
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {items.length > 0 ? (
        <ol aria-label={label} className="flex flex-col gap-2.5">
          {items.map((item) => (
            <li key={item.id} data-kind={item.kind} className="flex gap-2.5 text-sm">
              <span aria-hidden="true" className={cn('mt-1.5 h-2 w-2 flex-none rounded-full', DOT[item.tone])} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[rgb(var(--text-primary))]">{item.title}</span>
                {item.detail && <div className="text-xs text-[rgb(var(--text-secondary))]">{item.detail}</div>}
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{item.when}</span>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        !hasMore && <p className="text-sm text-[rgb(var(--text-tertiary))]">{empty}</p>
      )}
      {notice}
      {hasMore && onShowOlder && (
        <Button variant="link" size="sm" className="h-auto self-start px-0" onClick={onShowOlder} isLoading={loadingOlder}>
          {showOlderLabel}
        </Button>
      )}
    </div>
  )
}
