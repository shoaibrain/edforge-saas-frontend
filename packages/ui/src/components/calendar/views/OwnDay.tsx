import { useId, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import type { KindRegistry, OwnDayRow } from '../engine'
import { HAIR, ItemRow, ListHeading, RowTarget } from './ItemRow'

export interface ComingUpRow {
  id: string
  kind: string
  title: string
  detail?: string
  /** The hour, or the day when the hour says less: "10:00 AM", "Monday". */
  when: string
  /** The small line under it: "Friday", "Feb 15", "Due". */
  under?: string
}

export interface OwnDayProps {
  /** "Wednesday, February 10", for a screen reader. */
  label: string
  /** The person's hours in order (`timetableRows` for a timetable). */
  rows: readonly OwnDayRow[]
  /** Dated things after today, beside the day; under it on a phone. */
  comingUp?: { title: string; note: string; items: readonly ComingUpRow[] }
  kinds: KindRegistry
  selected?: string
  onSelect?: (id: string) => void
  /** The address with a row's quick look open, for a new tab. */
  hrefFor?: (id: string) => string
  /** A row's own button (a free hour's "Book a meeting"). */
  actionFor?: (row: OwnDayRow) => ReactNode
  formatTime: (minute: number) => string
  className?: string
}

/** Your own day, hour by hour, and what is coming after it. Goes in a `CalendarPane`. */
export function OwnDay({ label, rows, comingUp, kinds, selected, onSelect, hrefFor, actionFor, formatTime, className }: OwnDayProps) {
  const heading = useId()
  return (
    <div className={cn('flex items-stretch text-sm leading-5.5 text-text-primary phone:block', className)}>
      <div role="group" aria-label={label} className={cn('min-w-0', rows.length > 0 && 'flex-1')}>
        {rows.map((row) => (
          <Row key={row.id} row={row} on={row.id === selected} onSelect={onSelect} hrefFor={hrefFor} action={actionFor?.(row)} formatTime={formatTime} />
        ))}
      </div>
      {comingUp && comingUp.items.length > 0 && (
        <section aria-labelledby={heading} className={cn('min-w-0 overflow-hidden rounded-2xl border border-separator bg-background-secondary', rows.length === 0 && 'flex-1')}>
          <div id={heading}>
            <ListHeading name={comingUp.title} note={comingUp.note} />
          </div>
          {comingUp.items.map((item) => (
            <ItemRow key={item.id} id={item.id} kind={item.kind} kinds={kinds} title={item.title} time={item.when} under={item.under} detail={item.detail} href={hrefFor?.(item.id)} on={item.id === selected} onSelect={onSelect} />
          ))}
        </section>
      )}
    </div>
  )
}

interface RowProps extends Pick<OwnDayProps, 'onSelect' | 'hrefFor' | 'formatTime'> {
  row: OwnDayRow
  on: boolean
  action?: ReactNode
}

const OWN_ROW = 'flex min-h-15.5 w-full items-center gap-3.5 border-b-[0.5px] px-4.5 py-2 text-left phone:flex-wrap phone:gap-x-3 phone:gap-y-0.5 phone:px-3.5'

function Row({ row, on, onSelect, hrefFor, action, formatTime }: RowProps) {
  const inside = (
    <>
      <span className="flex w-21 flex-none flex-col phone:w-18">
        <b className="whitespace-nowrap text-phone-subhead font-bold leading-5 tabular-nums">{formatTime(row.start)}</b>
        <i className="text-xs not-italic leading-4 text-text-secondary">{row.under}</i>
      </span>
      <span className="flex min-w-0 flex-1 flex-col phone:basis-[calc(100%-120px)]">
        <b className={cn('text-phone-subhead leading-5', row.type ? 'font-medium text-text-secondary' : 'font-semibold')}>{row.title}</b>
        {row.detail && <span className="text-phone-footnote leading-4.5 text-text-secondary">{row.detail}</span>}
      </span>
      {row.note && <em className="text-right text-phone-footnote font-semibold not-italic leading-4.5 text-text-secondary phone:order-3 phone:basis-full phone:pl-21 phone:text-left phone:font-medium">{row.note}</em>}
      {row.leads && <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" strokeWidth={1.75} />}
    </>
  )
  if (row.type || !onSelect) {
    return (
      <div className={cn(OWN_ROW, HAIR, row.type === 'break' && 'min-h-12 bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_35%,transparent)]')}>
        {inside}
        {action}
      </div>
    )
  }
  return (
    <RowTarget
      id={row.id}
      href={hrefFor?.(row.id)}
      current={row.now ? 'time' : on || undefined}
      onSelect={onSelect}
      className={cn(
        OWN_ROW,
        HAIR,
        'cursor-pointer',
        row.now ? 'bg-[color-mix(in_srgb,rgb(var(--tint-soft))_45%,transparent)]' : on && 'bg-background-tertiary',
        on && 'shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]',
        focusRing,
        'focus-visible:ring-inset',
      )}
    >
      {inside}
    </RowTarget>
  )
}
