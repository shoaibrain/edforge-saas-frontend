/**
 * The Queue layout (people/leave/decide-leave, pending/student-leave/queue):
 * what waits for a decision, in a column beside the month it falls in, and a
 * request opened in a panel at the right edge with everything needed to say
 * yes or no in one look. The panel's foot names the result of the button
 * ("Approve 2 days") and says who is told; a role that only reads sees who
 * decides instead of buttons.
 *
 * Desktop: the list column (340px, or 360px `wide`) beside the board; the
 * panel lies over the board's edge with no scrim, so another row can be
 * opened while it is up. iPad: the column is 300px (330px `wide`) and the
 * panel comes with a scrim. Phone: the list alone (the page passes its list
 * view), and the request opens in the shared Sheet.
 */
import { Children, useEffect, useId, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { AlertCircle, ChevronDown, ChevronLeft, ChevronRight, WifiOff, X } from 'lucide-react'
import { getPhoneChrome, publishPhoneChrome } from '@edforge/config/phone-chrome'
import { cn, focusRing, focusRingInset } from '../../../utils'
import { Avatar } from '../../Avatar'
import { Sheet } from '../../Sheet'
import { stateButton } from '../../states/state-button'
import { useQueueDevice, usePanelSlide, type QueueDevice } from './device'

export interface QueueFace {
  id: string
  name: string
  photoUrl?: string | null
  schoolPhotoUrl?: string | null
}

const secondary = 'text-[rgb(var(--text-secondary))]'
const group = 'overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))]'
const grayButton = cn(
  stateButton.filled,
  'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] hover:brightness-[.97]',
)

function Face({ face, className }: { face: QueueFace; className?: string }) {
  return (
    <Avatar
      decorative
      name={face.name}
      photoUrl={face.photoUrl}
      schoolPhotoUrl={face.schoolPhotoUrl}
      className={className}
      data-clarity-mask="true"
    />
  )
}

/* ---------- the frame ---------- */

export interface QueueSplitProps {
  /** The waiting list and its groups. */
  list: ReactNode
  /** The month board. Left out on a phone, where the list stands alone. */
  board?: ReactNode
  /** The student queue's wider column: 360px on desktop, 330px on iPad. */
  wide?: boolean
  className?: string
}

export function QueueSplit({ list, board, wide = false, className }: QueueSplitProps) {
  const device = useQueueDevice()
  if (device === 'phone' || !board) return <div className={className}>{list}</div>
  const columns =
    device === 'desktop'
      ? wide
        ? 'grid-cols-[360px_minmax(0,1fr)]'
        : 'grid-cols-[340px_minmax(0,1fr)]'
      : wide
        ? 'grid-cols-[330px_minmax(0,1fr)]'
        : 'grid-cols-[300px_minmax(0,1fr)]'
  return (
    <div className={cn('grid items-start gap-6', columns, className)}>
      <div className="min-w-0">{list}</div>
      <div className="min-w-0">{board}</div>
    </div>
  )
}

/** The one line over the list that says what matters first ("Zoe Morris's leave starts today…"). */
export function QueueLead({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('m-0 mx-1 mb-3.5 text-phone-subhead leading-5.5', secondary, className)}>{children}</p>
}

export interface QueueSectionProps {
  /** "Waiting for you", or the group's name ("Grade 12"). */
  title: ReactNode
  /** The number beside the title. */
  count?: number
  /**
   * `lead` (default): the section heading in the display face ("Waiting for
   * you 3"). `quiet`: the same size in the secondary colour, as the student
   * queue draws all its headings. `group`: the small group heading ("Away today").
   */
  heading?: 'lead' | 'quiet' | 'group'
  /** The quiet line under the rows ("The principal decides leave. You can read each request."). */
  footnote?: ReactNode
  /** The last row of a long group: "8 more". `opens` when the rest unfold in place, and the first of them takes the focus. */
  more?: { label: string; onPress: () => void; opens?: boolean }
  /** What follows the rows with no gap: how fresh they are. */
  after?: ReactNode
  children: ReactNode
  className?: string
}

export function QueueSection({ title, count, heading = 'lead', footnote, more, after, children, className }: QueueSectionProps) {
  const id = useId()
  const rows = useRef<HTMLUListElement>(null)
  const openedAt = useRef<number | null>(null)
  useEffect(() => {
    if (openedAt.current === null || more) return
    rows.current?.children[openedAt.current]?.querySelector<HTMLElement>('a, button')?.focus()
    openedAt.current = null
  }, [more])
  const onMore = () => {
    if (more?.opens) openedAt.current = Children.toArray(children).length
    more?.onPress()
  }
  const MoreGlyph = more?.opens ? ChevronDown : ChevronRight
  return (
    <section aria-labelledby={id} className={cn('mb-6', className)}>
      {heading !== 'group' ? (
        <h2 id={id} className={cn('ef-display m-0 mx-1 mb-2 text-lg leading-6.5 font-semibold', heading === 'quiet' && cn('flex items-baseline gap-1.5', secondary))}>
          {title}
          {count !== undefined && <span className="font-normal"> {count}</span>}
        </h2>
      ) : (
        <h2 id={id} className={cn('m-0 mx-4 mb-1.5 text-phone-footnote leading-4.5 font-semibold', secondary)}>
          {title}
          {count !== undefined && <span className="ms-1.5 font-normal">{count}</span>}
        </h2>
      )}
      <div className={group}>
        <ul ref={rows} role="list" className="m-0 list-none p-0">
          {Children.map(children, (row) => row && <li>{row}</li>)}
        </ul>
        {more && (
          <button
            type="button"
            onClick={onMore}
            className={cn(
              'flex min-h-11 w-full items-center justify-between gap-3 border-0 bg-transparent px-4 py-2 text-left text-sm leading-[1.55] text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--background-tertiary)/0.5)]',
              focusRingInset,
            )}
          >
            {more.label}
            <MoreGlyph aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      </div>
      {footnote && <p className="m-0 mx-4 mt-1.5 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{footnote}</p>}
      {after}
    </section>
  )
}

export interface QueueRowProps {
  face: QueueFace
  /** The person's name. */
  title: ReactNode
  /** Quiet words beside the name: the student's class ("8 B"). */
  tag?: ReactNode
  /** "Personal · Feb 12 to 16 · 2 days". */
  sub?: ReactNode
  /** "Asked 2 days ago". */
  asked?: ReactNode
  /** A status at the end of the row (a `Waiting` badge on the phone list). */
  end?: ReactNode
  /** The request open in the panel. */
  selected?: boolean
  /**
   * How the open row shows: `tint` (the staff board) or `quiet`, the
   * tertiary ground of the student queue.
   */
  selectedTone?: 'tint' | 'quiet'
  /** The quiet row of "Away today": a 24px face and 15px name. */
  small?: boolean
  href?: string
  onSelect?: () => void
  className?: string
}

export function QueueRow({
  face,
  title,
  tag,
  sub,
  asked,
  end,
  selected = false,
  selectedTone = 'tint',
  small = false,
  href,
  onSelect,
  className,
}: QueueRowProps) {
  const interactive = Boolean(href || onSelect)
  const tint = selected && selectedTone === 'tint'
  const body = (
    <>
      <Face face={face} className={small ? 'h-6 w-6 text-3xs' : 'h-10 w-10 text-sm'} />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block truncate',
            small ? 'text-phone-subhead leading-5.5' : 'text-base leading-5.5',
            'font-medium',
            tint ? 'text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-primary))]',
          )}
        >
          {title}
          {tag && <> <span className={cn('text-sm leading-5.5 font-normal', secondary)}>{tag}</span></>}
        </span>
        {sub && <span className={cn('block text-phone-footnote leading-4.5', secondary)}>{sub}</span>}
        {asked && <span className="block text-phone-footnote leading-5.5 text-[rgb(var(--text-primary))]">{asked}</span>}
      </span>
      {end}
    </>
  )
  const classes = cn(
    'flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-inherit no-underline',
    selected
      ? tint
        ? 'bg-[rgb(var(--tint-soft))]'
        : 'bg-[rgb(var(--background-tertiary))]'
      : 'bg-[rgb(var(--background-secondary))]',
    interactive &&
      !selected &&
      'cursor-pointer hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,rgb(var(--background-secondary)))] active:bg-[rgb(var(--background-tertiary))]',
    interactive && focusRingInset,
    className,
  )
  if (href) {
    const click = (event: MouseEvent<HTMLAnchorElement>) => {
      if (!onSelect || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
      event.preventDefault()
      onSelect()
    }
    return (
      <a href={href} onClick={click} aria-current={selected ? 'true' : undefined} className={classes}>
        {body}
      </a>
    )
  }
  if (onSelect) {
    return (
      <button type="button" onClick={onSelect} aria-pressed={selected} className={cn(classes, 'border-0 font-[inherit]')}>
        {body}
      </button>
    )
  }
  return <div className={classes}>{body}</div>
}

/* ---------- the month board ---------- */

export interface QueueMonthItem {
  id: string
  /** "Angelina · asks", "Ryan", "3 away". */
  label: string
  /** Still asking, not decided: drawn outlined. */
  asking?: boolean
  /** The request open in the panel. */
  selected?: boolean
}

export interface QueueMonthDay {
  /** A stable key, e.g. the ISO day. */
  key: string
  /** The day of the month. */
  day: number
  /** The full date for screen readers: "Wednesday, February 10". */
  label: string
  /** A day of the month before or after. */
  outside?: boolean
  today?: boolean
  /** The school is shut: "Closed", or "Presidents' Day · closed". */
  closed?: string
  items?: readonly QueueMonthItem[]
}

export interface QueueMonthProps {
  /** "February 2027". */
  label: string
  /** The seven short weekday names, from the school's first day of the week. */
  weekdays: readonly string[]
  days: readonly QueueMonthDay[]
  /** The key under the board ("Outlined names are asking and not yet decided…"). */
  footnote?: ReactNode
  /** The student queue's board is a little shorter: 84px days on desktop, 76px on iPad. */
  compact?: boolean
  className?: string
}

export function QueueMonth({ label, weekdays, days, footnote, compact = false, className }: QueueMonthProps) {
  const device = useQueueDevice()
  const tall = compact ? (device === 'desktop' ? 'min-h-21' : 'min-h-19') : 'min-h-23'
  const weeks: QueueMonthDay[][] = []
  days.forEach((d, i) => {
    if (i % 7 === 0) weeks.push([])
    weeks[weeks.length - 1].push(d)
  })
  return (
    <div className={className}>
      <div role="grid" aria-label={label} className="overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]">
        <div role="row" className="grid grid-cols-7">
          {weekdays.map((w) => (
            <div key={w} role="columnheader" className={cn('px-2.5 pt-2.5 pb-1.5 text-phone-footnote font-semibold', secondary)}>
              {w}
            </div>
          ))}
        </div>
        {/* One seven-column grid for the whole month, as the frame draws it; the rows are for assistive technology. */}
        <div role="rowgroup" className="grid grid-cols-7">
          {weeks.map((week) => (
            <div key={week[0].key} role="row" className="contents">
              {week.map((d) => (
                <div
                  key={d.key}
                  role="gridcell"
                  aria-label={d.outside ? undefined : d.label}
                  aria-hidden={d.outside ? true : undefined}
                  className={cn(
                    'flex min-w-0 flex-col gap-0.75 border-t border-l border-[rgb(var(--separator))] px-1.25 pt-1.5 pb-2 [&:nth-child(7n+1)]:border-l-0',
                    tall,
                    d.closed && !d.outside && 'bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_45%,rgb(var(--background-secondary)))]',
                    d.outside && 'opacity-45',
                  )}
                >
                  <span className={cn('px-0.5 text-phone-footnote font-semibold', d.closed && secondary)}>
                    <span
                      className={cn(
                        d.today && 'rounded-full bg-[rgb(var(--text-primary))] px-1.75 text-[rgb(var(--background-secondary))]',
                      )}
                    >
                      {d.day}
                    </span>
                  </span>
                  {!d.outside && d.closed && <span className={cn('px-0.5 text-xs leading-5.5', secondary)}>{d.closed}</span>}
                  {!d.outside &&
                    !d.closed &&
                    d.items?.map((item) => (
                      <span
                        key={item.id}
                        data-clarity-mask="true"
                        className={cn(
                          'truncate rounded-[6px] px-1.5 py-0.75 text-xs leading-4',
                          item.selected
                            ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
                            : item.asking
                              ? 'bg-transparent text-[rgb(var(--text-secondary))] shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]'
                              : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
                        )}
                      >
                        {item.label}
                      </span>
                    ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {footnote && <p className="m-0 mx-4 mt-1.5 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{footnote}</p>}
    </div>
  )
}

export interface QueueMonthNavProps {
  /** "February 2027". */
  title: string
  previous: { label: string; onPress: () => void }
  next: { label: string; onPress: () => void }
  today?: { label: string; onPress: () => void }
  /** Pills at the end of the bar (Everyone, Month · List). On a phone they stand under the month, with Today at the other end. */
  end?: ReactNode
  /** The student queue's bar: 44px high, its month a little lighter. */
  compact?: boolean
  className?: string
}

const circle = cn(
  'ef-glass-clear-control ef-press grid h-9 w-9 flex-none place-items-center rounded-full border-0 text-[rgb(var(--text-primary))]',
  focusRing,
)
/** A pill in the month bar (kit `.ef-pill.on-page`): Today, and the page's own filter. */
export const queuePill = cn(
  'inline-flex h-9 flex-none items-center gap-1.5 rounded-full border-0 bg-[rgb(var(--background-secondary))] ps-3.5 pe-3 text-sm leading-5.5 font-medium text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_.5px_rgb(var(--separator))] touch:h-11',
  focusRing,
)

export function QueueMonthNav({ title, previous, next, today, end, compact = false, className }: QueueMonthNavProps) {
  const phone = useQueueDevice() === 'phone'
  const todayPill = today && (
    <button type="button" className={queuePill} onClick={today.onPress}>
      {today.label}
    </button>
  )
  const steps = (
    <>
      <button type="button" className={circle} aria-label={previous.label} onClick={previous.onPress}>
        <ChevronLeft aria-hidden="true" className="h-5 w-5" />
      </button>
      <b className={cn('text-center text-phone-body', phone ? 'flex-1' : 'min-w-30', compact ? 'font-semibold' : 'font-bold')}>{title}</b>
      <button type="button" className={circle} aria-label={next.label} onClick={next.onPress}>
        <ChevronRight aria-hidden="true" className="h-5 w-5" />
      </button>
    </>
  )
  if (phone) {
    return (
      <div className={className}>
        <div className="mt-1 mb-2 flex items-center gap-2">{steps}</div>
        <div className="mb-3 flex gap-2">
          {end}
          {todayPill && <span className="ms-auto flex">{todayPill}</span>}
        </div>
      </div>
    )
  }
  return (
    <div className={cn('mb-3 flex items-center', compact ? 'min-h-11 gap-2.5' : 'gap-2 py-2.5', className)}>
      {steps}
      {todayPill}
      {end && <span className="ms-auto flex items-center gap-2">{end}</span>}
    </div>
  )
}

/* ---------- the decision panel ---------- */

export interface DecidePanelProps {
  open: boolean
  onClose: () => void
  /** The panel's heading: "Leave request". */
  title: string
  /** The dialog's name: "Leave request from Angelina Turner". */
  label: string
  /** The close button's name. */
  closeLabel: string
  /** The foot: `DecideFoot`. */
  foot?: ReactNode
  /** The student queue's panel is 420px. */
  wide?: boolean
  /** A save in flight: no way out until it lands. */
  busy?: boolean
  children: ReactNode
}

function PanelHead({ title, closeLabel, onClose, busy, titleId }: { title: string; closeLabel: string; onClose: () => void; busy?: boolean; titleId?: string }) {
  return (
    <div className="flex items-center gap-2 pt-3.5 pr-4 pb-2 pl-5">
      <h2 id={titleId} className="ef-display m-0 flex-1 text-lg leading-6.5 font-semibold">
        {title}
      </h2>
      <button
        type="button"
        aria-label={closeLabel}
        onClick={onClose}
        disabled={busy}
        className={cn(
          'relative grid h-8 w-8 flex-none place-items-center rounded-full border-0 bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] after:absolute after:-inset-1.5 disabled:opacity-45',
          focusRing,
        )}
      >
        <X aria-hidden="true" className="h-4 w-4 stroke-[2.25]" />
      </button>
    </div>
  )
}

/**
 * What focus goes back to when the panel closes: what opened it, or, when the
 * panel was open from the start (a link to the request), the open row. Read
 * as the panel opens, while that row is still marked open.
 */
function panelOpener(): HTMLElement | null {
  const active = document.activeElement
  if (active instanceof HTMLElement && active !== document.body && !active.closest('[role="dialog"]')) return active
  return document.querySelector<HTMLElement>('a[aria-current="true"], button[aria-current="true"]')
}

function returnFocus(target: HTMLElement | null) {
  if (target?.isConnected) target.focus()
}

/** The dock hides while the panel's scrim is up, as the frame draws it. */
function useHideDock(open: boolean) {
  useEffect(() => {
    if (!open) return
    const current = getPhoneChrome()
    const handle = publishPhoneChrome({ ...(current ?? { title: '' }), hideTabBar: true })
    return () => handle.release()
  }, [open])
}

function SidePanel({ open, onClose, title, label, closeLabel, foot, wide, busy, children }: DecidePanelProps) {
  const ref = usePanelSlide<HTMLElement>(open)
  const titleId = useId()
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!open) return
    opener.current = panelOpener()
    ref.current?.focus()
    return () => returnFocus(opener.current)
  }, [open, ref])
  if (!open) return null
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && !busy) {
      event.stopPropagation()
      onClose()
    }
  }
  return createPortal(
    <aside
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={keys}
      className={cn(
        'fixed top-0 right-0 bottom-0 z-40 flex flex-col bg-[rgb(var(--background-secondary))] shadow-modal outline-none',
        wide ? 'w-105' : 'w-100',
      )}
    >
      <PanelHead title={title} closeLabel={closeLabel} onClose={onClose} busy={busy} titleId={titleId} />
      <div className="flex-1 overflow-y-auto px-5 pt-1 pb-5">{children}</div>
      {foot}
    </aside>,
    document.body,
  )
}

function ModalPanel({ open, onClose, title, label, closeLabel, foot, wide, busy, children }: DecidePanelProps) {
  const ref = usePanelSlide<HTMLDivElement>(open)
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!open) return
    opener.current = panelOpener()
    return () => {
      const back = opener.current
      window.setTimeout(() => returnFocus(back), 0)
    }
  }, [open])
  return (
    <Dialog open={open} onClose={busy ? () => undefined : onClose} className="fixed inset-0 z-50">
      <div aria-hidden="true" className="ef-sheet-scrim" />
      <DialogPanel
        as="aside"
        role="none"
        ref={ref}
        aria-label={label}
        className={cn(
          'fixed top-0 right-0 bottom-0 flex flex-col bg-[rgb(var(--background-secondary))] shadow-modal outline-none',
          wide ? 'w-105' : 'w-100',
        )}
      >
        <div className="flex items-center gap-2 pt-3.5 pr-4 pb-2 pl-5">
          <DialogTitle className="ef-display m-0 flex-1 text-lg leading-6.5 font-semibold">{title}</DialogTitle>
          <button
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            disabled={busy}
            className={cn(
              'relative grid h-8 w-8 flex-none place-items-center rounded-full border-0 bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] after:absolute after:-inset-1.5 disabled:opacity-45',
              focusRing,
            )}
          >
            <X aria-hidden="true" className="h-4 w-4 stroke-[2.25]" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pt-1 pb-5">{children}</div>
        {foot}
      </DialogPanel>
    </Dialog>
  )
}

/**
 * One request, opened beside the queue. Desktop: a panel at the right edge
 * over the board, no scrim. iPad: the same panel with a scrim. Phone: the
 * shared Sheet, with the foot pinned.
 */
export function DecidePanel(props: DecidePanelProps) {
  const device = useQueueDevice()
  useHideDock(props.open && device !== 'desktop')
  if (device === 'phone') {
    return (
      <Sheet
        open={props.open}
        onClose={props.onClose}
        title={props.title}
        closeLabel={props.closeLabel}
        closeDisabled={props.busy}
        footer={props.foot}
      >
        {props.children}
      </Sheet>
    )
  }
  return device === 'desktop' ? <SidePanel {...props} /> : <ModalPanel {...props} />
}

/** The person the request is from: a 56px face, the name and one line. */
export function DecideWho({ face, name, meta, className }: { face: QueueFace; name: ReactNode; meta?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex items-center gap-3.5', className)} data-clarity-mask="true">
      <Face face={face} className="h-14 w-14 text-lg" />
      <div className="min-w-0">
        <div className="text-lg leading-6 font-semibold">{name}</div>
        {meta && <div className={cn('text-sm leading-5', secondary)}>{meta}</div>}
      </div>
    </div>
  )
}

/** A heading inside the panel ("Her classes"). */
export function DecideHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn('m-0 mx-4 mt-5 mb-1.5 text-phone-footnote leading-4.5 font-semibold', secondary, className)}>{children}</h3>
}

/** The quiet line under a block ("The reason is seen by the school's leaders and Angelina only."). */
export function DecideFine({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('m-0 mx-4 mt-1.5 text-xs leading-4 text-[rgb(var(--text-tertiary))]', className)}>{children}</p>
}

/** A white group inside the panel: rows, or one padded line (`padded`). */
export function DecideGroup({ children, padded = false, className }: { children: ReactNode; padded?: boolean; className?: string }) {
  return <div className={cn(group, padded && 'px-4 py-3.5', className)}>{children}</div>
}

export interface DecideItemProps {
  /** A 32px tile with the item's glyph, or a face. */
  lead?: ReactNode
  title: ReactNode
  /** Quiet lines under the title. */
  lines?: readonly ReactNode[]
  /** A plain button at the end ("Change", "Pick cover"). */
  action?: { label: string; name?: string; onPress: () => void }
  className?: string
}

export function DecideItem({ lead, title, lines, action, className }: DecideItemProps) {
  return (
    <div className={cn('flex min-h-12 items-center gap-3 px-4 py-2', className)}>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-phone-subhead leading-5.5 font-medium">{title}</span>
        {lines?.map((line, i) => (
          <span key={i} className={cn('block text-phone-footnote leading-4.5', secondary)}>
            {line}
          </span>
        ))}
      </span>
      {action && (
        <button type="button" aria-label={action.name} onClick={action.onPress} className={cn(stateButton.plain, 'flex-none')}>
          {action.label}
        </button>
      )}
    </div>
  )
}

/** The 32px glyph tile of a panel row. */
export function DecideTile({ children }: { children: ReactNode }) {
  return (
    <span className={cn('grid h-8 w-8 flex-none place-items-center rounded-[var(--radius-sm)] bg-[rgb(var(--background-tertiary))] [&_svg]:h-5 [&_svg]:w-5', secondary)}>
      {children}
    </span>
  )
}

/**
 * A line at the top of the panel's body: a save that failed ("Couldn't approve
 * just now. Nothing changed…") or a request that changed under you.
 */
export function DecideNotice({ children, tone = 'error', className }: { children: ReactNode; tone?: 'error' | 'quiet'; className?: string }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mb-4 flex items-center gap-2.5 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 py-2.5 text-sm leading-5 text-[rgb(var(--text-primary))]',
        className,
      )}
    >
      <AlertCircle aria-hidden="true" className={cn('h-5 w-5 flex-none', secondary)} />
      <span>{children}</span>
    </div>
  )
}

export interface DecideFootProps {
  /** What the button does and who is told; bold words with <b>. Read only: who decides. */
  summary: ReactNode
  /** Offline: "No internet · saves on this phone, sends when online". */
  offline?: ReactNode
  /** The way to say no ("Turn down"). Left out with `approve` for a role that only reads. */
  decline?: { label: string; onPress: () => void }
  /** The button that names the result ("Approve 2 days"). */
  approve?: { label: string; onPress: () => void; icon?: ReactNode }
  busy?: boolean
  className?: string
}

export function DecideFoot({ summary, offline, decline, approve, busy = false, className }: DecideFootProps) {
  const device = useQueueDevice()
  const big = 'min-h-12 w-full text-base'
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 bg-[rgb(var(--background-secondary))]',
        device !== 'phone' && 'border-t-[.5px] border-[rgb(var(--separator))] px-5 pt-3 pb-4',
        className,
      )}
    >
      <p className={cn('m-0 text-sm leading-5 [&_b]:font-semibold [&_b]:text-[rgb(var(--text-primary))]', secondary)}>
        {offline && (
          <span className="flex items-center gap-1.5">
            <WifiOff aria-hidden="true" className="h-4 w-4 flex-none" />
            {offline}
          </span>
        )}
        {summary}
      </p>
      {(decline || approve) && (
        <div className="flex flex-nowrap gap-2">
          {decline && (
            <button type="button" className={cn(grayButton, big, 'flex-1')} onClick={decline.onPress} disabled={busy}>
              {decline.label}
            </button>
          )}
          {approve && (
            <button
              type="button"
              className={cn(stateButton.filled, big, 'flex-2')}
              onClick={busy ? undefined : approve.onPress}
              aria-disabled={busy || undefined}
              aria-busy={busy || undefined}
            >
              {approve.icon}
              {approve.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------- loading ---------- */

const bone = 'block rounded-[6px] bg-[rgb(var(--background-tertiary))]'

/** The waiting list while it loads: faces and two lines, a third block at the end. */
export function QueueListSkeleton({ rows = 9, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn(group, className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 px-4 py-2">
          <span className="h-10 w-10 flex-none rounded-full bg-[rgb(var(--background-tertiary))]" />
          <span className="flex-1">
            <span className={cn(bone, 'h-3.5 w-20')} />
            <span className={cn(bone, 'mt-2 h-3 w-15')} />
          </span>
          <span className={cn(bone, 'h-3 w-15 rounded-full')} />
        </div>
      ))}
    </div>
  )
}

/** The month board while it loads: the grid with a mark in each day. */
export function QueueMonthSkeleton({ weeks = 5, className }: { weeks?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))]', className)}>
      {Array.from({ length: weeks }, (_, w) => (
        <div key={w} className="grid grid-cols-7">
          {Array.from({ length: 7 }, (_, d) => (
            <div
              key={d}
              className={cn('min-h-23 border-l border-[rgb(var(--separator))] p-1.5 first:border-l-0', w > 0 && 'border-t')}
            >
              <span className={cn(bone, 'h-2.5 w-4.5 rounded-full')} />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export type { QueueDevice }
