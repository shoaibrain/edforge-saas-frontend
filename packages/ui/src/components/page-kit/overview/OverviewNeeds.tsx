/**
 * What needs someone and has no hour (rulebook 5.1, TD-2): a titled card of
 * rows, each a 36px area tile, a line, a sub line and one tonal action. Beside
 * the day it wraps the action under the line; on a phone the whole row is the
 * link, with a chevron and no button (today.js `need`).
 * Nothing in it means it is not drawn (TD-3).
 */
import { useId, type ElementType, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useIsPhone } from '../../../hooks/useBreakpoint'
import { cn, focusRing } from '../../../utils'

export interface NeedRow {
  key: string
  /** The area's glyph, already coloured by the page (area soft ground, area ink). */
  tile: ReactNode
  title: ReactNode
  sub?: ReactNode
  subTone?: 'warning'
  action?: ReactNode
  /** Where the action goes, and its words: on a phone the row is this link, or a button where it opens a sheet. */
  open?: { href: string; label: string } | { onSelect: () => void; label: string }
}

export interface OverviewNeedsProps {
  title: ReactNode
  rows: readonly NeedRow[]
  /** Replaces the card when this block couldn't be read. */
  error?: ReactNode
  /** In the side column the action wraps under the line. */
  beside?: boolean
  className?: string
}

export function OverviewNeeds({ title, rows, error, beside = false, className }: OverviewNeedsProps) {
  const id = useId()
  const phone = useIsPhone()
  if (!error && rows.length === 0) return null
  return (
    <section aria-labelledby={id} className={cn('mb-5.5 flex min-w-0 flex-col gap-2', className)}>
      <div className="flex items-baseline gap-3">
        <h2 id={id} className="ef-display m-0 text-lg font-semibold leading-6.5 tracking-[-0.01em]">{title}</h2>
      </div>
      {error ?? (
        <div className="overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary">
          {rows.map((r, i) => {
            const link = phone ? r.open : undefined
            const href = link && 'href' in link ? link.href : undefined
            const select = link && 'onSelect' in link ? link.onSelect : undefined
            const Row: ElementType = href ? 'a' : select ? 'button' : 'div'
            return (
              <Row
                key={r.key}
                href={href}
                type={select ? 'button' : undefined}
                onClick={select}
                aria-label={link?.label}
                className={cn(
                  'flex items-center gap-3.5 px-4 py-3',
                  beside && 'flex-wrap phone:flex-nowrap',
                  i > 0 && 'border-t-[0.5px] border-separator',
                  link && cn('text-inherit no-underline', focusRing),
                  select && 'w-full cursor-pointer border-x-0 border-b-0 bg-transparent text-left font-[inherit]',
                  select && i === 0 && 'border-t-0',
                )}
              >
                <span aria-hidden="true" className="grid h-9 w-9 flex-none place-items-center rounded-[10px] [&_svg]:h-5 [&_svg]:w-5">
                  {r.tile}
                </span>
                <span className={cn('min-w-0 flex-1', beside && 'basis-[calc(100%-64px)] phone:basis-auto')}>
                  <b className="block text-phone-subhead font-semibold leading-5">{r.title}</b>
                  {r.sub && (
                    <span className={cn('block text-phone-footnote leading-4.5', r.subTone === 'warning' ? 'text-state-warning-fg' : 'text-text-secondary')}>{r.sub}</span>
                  )}
                </span>
                {link
                  ? <ChevronRight aria-hidden="true" strokeWidth={1.75} className="h-4.5 w-4.5 flex-none text-text-tertiary" />
                  : r.action && <span className={cn('flex-none', beside && 'ml-12.5 phone:ml-0')}>{r.action}</span>}
              </Row>
            )
          })}
        </div>
      )}
    </section>
  )
}
