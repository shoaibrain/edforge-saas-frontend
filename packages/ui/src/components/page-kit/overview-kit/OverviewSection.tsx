/**
 * A bounded block (rulebook 5.1, T-6): a heading with its one link, one
 * summary line, then a card of one-line rows and an optional foot. Each block
 * fails alone (pass `error`), never the page. A block with nothing in it is
 * not drawn (TD-3): the page leaves it out.
 */
import { useId, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn, focusRing, focusRingInset } from '../../../utils'

/** A row's ring is drawn inside it: the card clips anything past a row's edge. */
const ROW_RING = cn(focusRingInset, 'focus-visible:-outline-offset-2!')

// `max-[19em]` is large text on a phone (no phone is that narrow at the usual size): a tile grows with the text,
// so a row's words go under it instead of being squeezed beside it.

export interface OverviewRow {
  key: string
  /** A face or a 36px tile. `round` for a person. */
  lead?: ReactNode
  round?: boolean
  /** An 80px date tile in place of a lead ("Thursday" over "Feb 11"); `now` tints today's. */
  date?: { day: ReactNode; date: ReactNode; now?: boolean }
  title: ReactNode
  sub?: ReactNode
  subTone?: 'warning'
  value?: ReactNode
  strong?: boolean
  href?: string
  onSelect?: () => void
  label?: string
  /** What the row holds in place of all of the above: a request decided where it is read. */
  body?: ReactNode
}

export interface OverviewSectionProps {
  title: ReactNode
  /** `plain`: the list pages' drawn heading link (.sect-h a): medium, no chevron. */
  link?: { label: ReactNode; href?: string; onSelect?: () => void; plain?: boolean }
  summary?: ReactNode
  rows?: readonly OverviewRow[]
  foot?: { text?: ReactNode; label: ReactNode; href?: string; onSelect?: () => void }
  /** Replaces the card when this block couldn't be read (the states kit's block error). */
  error?: ReactNode
  children?: ReactNode
  className?: string
}

/** `inline`: a link in a line of text, which takes only its words; a row fills the card. */
function Go({ href, onSelect, className, children, label, ring = focusRing, inline }: { href?: string; onSelect?: () => void; className: string; children: ReactNode; label?: string; ring?: string; inline?: boolean }) {
  if (href) return <a href={href} aria-label={label} className={cn(className, ring)} onClick={onSelect ? (e) => { e.preventDefault(); onSelect() } : undefined}>{children}</a>
  if (onSelect) return <button type="button" aria-label={label} onClick={onSelect} className={cn(className, !inline && 'w-full text-left', ring)}>{children}</button>
  return <div className={className}>{children}</div>
}

export function OverviewSection({ title, link, summary, rows, foot, error, children, className }: OverviewSectionProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('mb-5.5 flex min-w-0 flex-col gap-2', className)}>
      <div className="flex items-baseline gap-3">
        <h2 id={id} className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-[-0.01em]">{title}</h2>
        {link && (
          <Go inline href={link.href} onSelect={link.onSelect} className={cn('ml-auto inline-flex items-center gap-0.5 rounded text-sm no-underline', link.plain ? 'font-medium text-tint' : 'font-semibold text-tint-ink')}>
            {link.label}
            {!link.plain && <ChevronRight aria-hidden="true" strokeWidth={1.75} className="h-4.5 w-4.5" />}
          </Go>
        )}
      </div>
      {summary && <p className="-mt-1.5 mb-0 text-sm leading-5.5 text-text-secondary">{summary}</p>}
      {error ?? (
        <>
          {rows && rows.length > 0 && (
            <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
              {rows.map((r, i) => r.body ? (
                <div key={r.key} className={cn('px-4 py-3', i > 0 && 'border-t-[0.5px] border-separator')}>{r.body}</div>
              ) : (
                <Go
                  key={r.key}
                  href={r.href}
                  onSelect={r.onSelect}
                  label={r.label}
                  ring={ROW_RING}
                  className={cn(
                    'box-border flex min-h-14 items-center gap-3 py-2 pl-4 pr-3.5 text-text-primary no-underline touch:min-h-15 max-[19em]:flex-wrap',
                    i > 0 && 'border-t-[0.5px] border-separator',
                    (r.href || r.onSelect) && 'hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_4%,transparent)]',
                  )}
                >
                  {r.lead && (
                    <span className={cn('grid h-9 w-9 flex-none place-items-center overflow-hidden bg-background-tertiary text-xs font-bold text-text-secondary', r.round ? 'rounded-full font-semibold' : 'rounded-[10px]')}>
                      {r.lead}
                    </span>
                  )}
                  {r.date && (
                    <span className={cn('flex h-11 w-20 flex-none flex-col items-center justify-center rounded-[10px] leading-none', r.date.now ? 'bg-tint-soft text-tint-ink' : 'bg-background-tertiary')}>
                      <b className="whitespace-nowrap text-sm font-bold leading-none tabular-nums">{r.date.day}</b>
                      <i className={cn(
                        /* allow-arbitrary-spacing: the date tile's second line is 11px over 13px (.dt i) */
                        'mt-0.75 text-[11px] not-italic leading-[13px]', r.date.now ? 'text-tint-ink' : 'text-text-secondary')}>{r.date.date}</i>
                    </span>
                  )}
                  <span className={cn('min-w-0 flex-1', r.value == null ? 'max-[19em]:basis-[calc(100%-2rem)]' : 'max-[19em]:basis-full')}>
                    <span className="block break-words text-phone-subhead font-semibold leading-5">{r.title}</span>
                    {r.sub && (
                      <span className={cn('block break-words text-phone-footnote leading-4.5', r.subTone === 'warning' ? 'text-state-warning-fg' : 'text-text-secondary')}>{r.sub}</span>
                    )}
                  </span>
                  {r.value != null && (
                    <span className={cn('flex-none whitespace-nowrap text-sm leading-5 tabular-nums', r.strong ? 'font-semibold text-text-primary' : 'text-text-secondary')}>{r.value}</span>
                  )}
                  {(r.href || r.onSelect) && <ChevronRight aria-hidden="true" strokeWidth={1.75} className="h-4.5 w-4.5 flex-none text-text-tertiary" />}
                </Go>
              ))}
              {foot && (
                <Go href={foot.href} onSelect={foot.onSelect} ring={ROW_RING} className="flex min-h-11 items-center gap-1.5 max-[19em]:flex-wrap border-t-[0.5px] border-separator pl-4 pr-3.5 text-sm leading-5 tabular-nums text-text-secondary no-underline">
                  {foot.text}
                  <b className="ml-auto inline-flex items-center gap-0.5 whitespace-nowrap font-semibold text-tint-ink max-[19em]:whitespace-normal">
                    {foot.label}
                    <ChevronRight aria-hidden="true" strokeWidth={1.75} className="h-4.5 w-4.5" />
                  </b>
                </Go>
              )}
            </div>
          )}
          {children}
        </>
      )}
    </section>
  )
}
