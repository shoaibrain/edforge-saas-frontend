/**
 * The module overview kit (P-3, round 4). The owner picked the list band's T
 * shape as the one grammar for every overview, with no cards:
 *
 * - the hero is the band itself: `PulseBand` with a head row, a picture
 *   `strip` and figure columns (`PulseSection`), each column carrying its
 *   one action (`go`: "See them →");
 * - panels below it (Coming up, Collected by month, Today's payments) use
 *   the same surface and head row: `OverviewPanel`;
 * - setup and the pages that are links, not places, close the page as a
 *   quiet row of links: `OverviewLinks`.
 *
 * The head is `PageHero variant="overview"`. None of these reads anything:
 * every figure comes from the page's own reads.
 */
import { useId, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { IconChip } from '../hig/IconChip'
import type { CrayonHue } from '../hig/tones'
import { PulseBand } from './Pulse'
import { useKitText } from './kit-labels'

export interface OverviewPanelProps {
  /** The panel's name, bold in the head row: "Coming up", "Collected NPR 61.0 lakh". */
  title: string
  /** The quiet words after it: "from the calendar". */
  note?: ReactNode
  /** The panel's one link, at the end of the head row: "Calendar". An arrow follows it. */
  more?: { label: ReactNode; href?: string; onClick?: () => void }
  children: ReactNode
  className?: string
}

/** A panel under the band (round 4 `opanel`): the band's surface and head row over one body. */
export function OverviewPanel({ title, note, more, children, className }: OverviewPanelProps) {
  return (
    <PulseBand
      label={title}
      className={className}
      head={
        <>
          <b className="title-2 text-[rgb(var(--text-primary))]">{title}</b>
          {note && (
            <span>
              <span aria-hidden="true">· </span>
              {note}
            </span>
          )}
          {more && (
            <a
              href={more.href ?? '#'}
              onClick={more.onClick ? (e) => { e.preventDefault(); more.onClick?.() } : undefined}
              className={cn('ml-auto inline-flex min-h-11 items-center gap-1 rounded-md font-semibold text-[rgb(var(--tint))] no-underline [@media(pointer:fine)]:min-h-0', focusRing)}
            >
              {more.label}
              <span aria-hidden="true">→</span>
            </a>
          )}
        </>
      }
      strip={children}
    />
  )
}

export interface OverviewLink {
  id: string
  label: ReactNode
  /** What it holds, quiet after the label: a count (written in the reader's digits) or a short word ("2083 open"). Left out when not known. */
  count?: number | string | null
  icon: LucideIcon
  tone: CrayonHue
  href?: string
  onClick?: () => void
}

export interface OverviewLinksProps {
  /** The row's name: "Set up", "Also in Finance". */
  label: string
  items: readonly OverviewLink[]
  className?: string
}

/** A quiet row of links (round 4 `lrow`): a small uppercase name, then one pill per page. */
export function OverviewLinks({ label, items, className }: OverviewLinksProps) {
  const kit = useKitText()
  const id = useId()
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <span id={id} className="mr-1 text-xs font-bold uppercase tracking-[0.06em] text-[rgb(var(--text-tertiary))]">
        {label}
      </span>
      <ul aria-labelledby={id} className="m-0 flex list-none flex-wrap gap-2 p-0">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={item.href ?? '#'}
              onClick={item.onClick ? (e) => { e.preventDefault(); item.onClick?.() } : undefined}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-full bg-[rgb(var(--background-secondary))] pl-2.5 pr-3.5 text-sm font-semibold text-[rgb(var(--text-primary))] no-underline shadow-[inset_0_0_0_1px_rgb(var(--border-primary)/0.15)] hover:bg-[rgb(var(--background-tertiary))]',
                focusRing,
              )}
            >
              <IconChip icon={item.icon} tone={item.tone} size={22} />
              {item.label}
              {item.count !== undefined && item.count !== null && (
                <>
                  {' '}
                  <em className="font-semibold not-italic tabular-nums text-[rgb(var(--text-tertiary))]">{typeof item.count === 'number' ? kit.n(item.count) : item.count}</em>
                </>
              )}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
