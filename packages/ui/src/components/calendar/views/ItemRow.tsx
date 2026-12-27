import type { AriaAttributes, MouseEvent, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { isModifiedClick } from '../../data-table/row-href'
import type { KindRegistry } from '../engine'
import { KindTile, OrganizationMark } from './KindMark'

export const HAIR = 'border-separator'
export const ROW = 'flex min-h-15 w-full items-center gap-3.5 border-b-[0.5px] px-4.5 py-2 text-left phone:gap-3 phone:px-3.5 phone:py-2.5'
export const TIME = 'flex w-21 flex-none flex-col phone:w-17.5'

export interface RowTargetProps {
  id: string
  /** The address with this row's quick look open; without one the row is a button. */
  href?: string
  current?: AriaAttributes['aria-current']
  onSelect?: (id: string) => void
  className: string
  children: ReactNode
}

/** A line that opens its quick look here, or in a new tab as any link does. */
export function RowTarget({ id, href, current, onSelect, className, children }: RowTargetProps) {
  if (href === undefined) {
    return (
      <button type="button" data-item={id} aria-current={current} onClick={() => onSelect?.(id)} className={className}>
        {children}
      </button>
    )
  }
  const open = (event: MouseEvent<HTMLElement>) => {
    if (isModifiedClick(event)) return
    event.preventDefault()
    onSelect?.(id)
  }
  return (
    <a data-item={id} href={href} aria-current={current} onClick={open} className={cn('text-text-primary no-underline', className)}>
      {children}
    </a>
  )
}

export interface ItemRowProps {
  id: string
  kind: string
  kinds: KindRegistry
  title: string
  /** "10:00 AM", or the day where the time says less. */
  time: string
  /** The small line under the time. */
  under?: string
  detail?: ReactNode
  /** "Set by the organization", for what only it can change. */
  organization?: string
  href?: string
  on: boolean
  onSelect?: (id: string) => void
}

/** One line of a calendar list: when, the kind on its layer's fill, what, and a line under it. */
export function ItemRow({ id, kind, kinds, title, time, under, detail, organization, href, on, onSelect }: ItemRowProps) {
  return (
    <RowTarget
      id={id}
      href={href}
      current={on || undefined}
      onSelect={onSelect}
      className={cn(ROW, HAIR, 'cursor-pointer', on ? 'bg-background-tertiary' : 'hover:bg-[color-mix(in_srgb,rgb(var(--text-primary))_4%,transparent)]', focusRing, 'focus-visible:ring-inset')}
    >
      <span className={TIME}>
        <b className="whitespace-nowrap text-sm font-semibold leading-4.5 tabular-nums">{time}</b>
        {under && <i className="text-xs not-italic leading-4 text-text-secondary">{under}</i>}
      </span>
      <KindTile kind={kind} kinds={kinds} />
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-phone-subhead font-semibold leading-5">
          {title}
          {organization && <OrganizationMark words={organization} className="ml-1.5" />}
        </b>
        {detail && <span className="text-phone-footnote leading-4.5 text-text-secondary">{detail}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="hidden h-4.5 w-4.5 flex-none text-text-tertiary phone:block" strokeWidth={1.75} />
    </RowTarget>
  )
}

/** The line that heads a day or a part of a list. */
/** `plain` sits on its pane with no band or rule of its own. */
export function ListHeading({ name, note, sticky, plain }: { name: string; note: string; sticky?: boolean; plain?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-baseline gap-2 px-4.5 pb-2 phone:px-3.5',
        plain ? 'pt-4' : 'border-b-[0.5px] bg-[color-mix(in_srgb,rgb(var(--background-secondary))_92%,transparent)] pt-3',
        sticky && 'sticky top-[calc(var(--ef-bar-h,0px)+var(--ef-cal-bar-h,0px))] z-[1] backdrop-blur-[12px]',
        HAIR,
      )}
    >
      <b className="text-phone-subhead font-bold leading-5">{name}</b>
      <span className="text-phone-footnote leading-4.5 text-text-secondary">{note}</span>
    </div>
  )
}
