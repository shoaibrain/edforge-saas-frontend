/**
 * The results (`.k-res`): a listbox of sections in everyday words (Students,
 * Parents, Staff, Classes, Invoices, Things to do, Go to, Settings), at most
 * three rows each. The row you pick opens in place with one sentence and its
 * next step as the one filled button, with Open beside it. The row the
 * arrows reach takes the hover look: the design draws no separate keyboard
 * highlight.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { enter } from './motion'

export function SearchResults({ id, label = 'Results', children, status }: { id: string; label?: string; children: ReactNode; status?: string }) {
  return (
    <>
      <div id={id} role="listbox" aria-label={label} className="min-h-0 flex-1 overflow-auto border-t-[0.5px] border-separator pb-2.5 phone:border-t-0">
        {children}
      </div>
      <span role="status" aria-live="polite" className="sr-only">{status}</span>
    </>
  )
}

export function SearchSection({ title }: { title: ReactNode }) {
  return <div role="presentation" className="px-4.5 pb-1 pt-3.5 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{title}</div>
}

export interface SearchOptionProps {
  id: string
  /** A face (round) or a glyph in a 28px tile. */
  lead: ReactNode
  round?: boolean
  title: ReactNode
  sub?: ReactNode
  subTone?: 'warning'
  active?: boolean
  /** Picked: the row opens in place. */
  open?: boolean
  /**
   * The one selected option: the arrowed row when there is one, else the open
   * row (`selectedIndex` from useSearchList). Left out, only `active` counts.
   */
  selected?: boolean
  say?: ReactNode
  /** The next step (the one filled button) and Open, from the shared buttons. */
  actions?: ReactNode
  onPick: () => void
  onHover?: () => void
  /** Names and ids are masked in session replay. */
  personal?: boolean
}

export function SearchOption({ id, lead, round, title, sub, subTone, active, open, selected, say, actions, onPick, onHover, personal }: SearchOptionProps) {
  const detail = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) enter(detail.current, 'rise')
  }, [open])
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected ?? !!active}
      data-open={open || undefined}
      onClick={open ? undefined : onPick}
      onMouseMove={onHover}
      className={cn(
        'mx-1.5 block cursor-pointer rounded-[14px] px-3 py-2 text-text-primary',
        open ? 'cursor-default bg-tint-soft' : active ? 'bg-[color-mix(in_srgb,rgb(var(--text-primary))_4%,transparent)]' : 'hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_4%,transparent)]',
      )}
    >
      <div className="flex min-h-9 items-center gap-3 touch:min-h-11">
        <span aria-hidden="true" className={cn(
          /* allow-arbitrary-spacing: the 28px lead's initials are 11px (.k-av) */
          'grid h-7 w-7 flex-none place-items-center overflow-hidden text-[11px] text-text-secondary touch:h-9 touch:w-9 [&_svg]:h-4 [&_svg]:w-4',
          round ? 'rounded-full' : 'rounded-lg bg-background-tertiary',
          open && 'bg-background-secondary',
        )}>
          {lead}
        </span>
        <div className="min-w-0 flex-1">
          <div data-clarity-mask={personal ? 'true' : undefined} className={cn('text-phone-subhead font-medium leading-5', open && 'text-tint-ink')}>{title}</div>
          {sub && <div data-clarity-mask={personal ? 'true' : undefined} className={cn('truncate text-phone-footnote leading-4.5', subTone === 'warning' ? 'text-state-warning-fg' : 'text-text-secondary')}>{sub}</div>}
        </div>
        {!open && <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" />}
      </div>
      {open && (say || actions) && (
        <div ref={detail}>
          {say && <p className="mb-2.5 ml-10 mt-1.5 text-sm leading-5 text-text-primary touch:ml-12">{say}</p>}
          {actions && (
            <div
              className={cn(
                'mb-1 ml-10 flex gap-2 touch:ml-12',
                /* .k-bt .ef-btn: 34px pills (44px on touch); a plain one sits on background-secondary */
                '[&>*]:h-8.5 [&>*]:min-h-8.5 [&>*]:rounded-full [&>*]:px-3.5 [&>*]:text-sm',
                'touch:[&>*]:h-11 touch:[&>*]:min-h-11 touch:[&>*]:px-4.5 touch:[&>*]:text-phone-subhead',
                '[&>*:not(.filled)]:bg-background-secondary',
              )}
            >
              {actions}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Your usual jobs before typing: the round job chips (shared parts) in a group. */
export function SearchJobs({ label = 'Your usual jobs', children }: { label?: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2 px-4 pb-0.5 pt-3.5">{children}</div>
}

/** Recently opened: chips with a face or a tile. */
export function SearchRecent({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2 px-4 pb-1 pt-1.5">{children}</div>
}

/** `glyph`: the lead is an icon, drawn in the kit's round 28px tile (.k-rc .k-tile), not a face. */
export function SearchRecentChip({ lead, glyph, children, href, onSelect }: { lead: ReactNode; glyph?: boolean; children: ReactNode; href?: string; onSelect?: () => void }) {
  const look = cn(
    'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border-0 bg-transparent pl-1 pr-3 text-sm leading-4.5 text-text-primary no-underline shadow-[inset_0_0_0_1px_rgb(var(--separator))] touch:h-11',
    '[&>span:first-child]:grid [&>span:first-child]:h-7 [&>span:first-child]:w-7 [&>span:first-child]:place-items-center [&>span:first-child]:overflow-hidden [&>span:first-child]:rounded-full',
    glyph && '[&>span:first-child]:bg-background-tertiary [&>span:first-child]:text-text-secondary [&>span:first-child_svg]:h-4 [&>span:first-child_svg]:w-4',
    focusRing,
  )
  const inner = <><span aria-hidden="true">{lead}</span><span>{children}</span></>
  if (href) return <a href={href} className={look} onClick={onSelect ? (e) => { e.preventDefault(); onSelect() } : undefined}>{inner}</a>
  return <button type="button" className={look} onClick={onSelect}>{inner}</button>
}

/** "See all 14 students", under a group that has more than three. */
export function SearchMore({ children, href, onSelect }: { children: ReactNode; href?: string; onSelect?: () => void }) {
  return (
    <a href={href ?? '#'} onClick={onSelect ? (e) => { e.preventDefault(); onSelect() } : undefined}
      className={cn('inline-block px-4.5 pb-0.5 pt-1.5 text-sm font-medium leading-5 text-tint-ink no-underline', focusRing)}>
      {children}
    </a>
  )
}

/** Nothing found: what it looked for, then what to try. */
export function SearchNone({ line, hint }: { line: ReactNode; hint?: ReactNode }) {
  return (
    <div className="px-4.5 pb-3.5 pt-5.5 text-phone-subhead leading-5.5 text-text-primary">
      {line}
      {hint && <span className="mt-0.5 block text-sm text-text-secondary">{hint}</span>}
    </div>
  )
}

/** A quiet working line while results load, under what is already shown. */
export function SearchBusy({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-4.5 py-2.5 text-phone-footnote text-text-secondary">
      <span aria-hidden="true" className="ef-spin" />
      {children}
    </div>
  )
}
