/**
 * The panel beside a list that shows one row without leaving the page
 * (`?sel=` in the URL). A paper-toned top for the record's headline, then
 * blocks of detail, then the actions. Esc closes it and hands focus back to
 * the row that opened it.
 *
 * In the page (#790 S6-07, P-2 boards 6 and 13): `QuickLookFrame` puts the
 * card beside the table at 1280 and up, 384 px (Students) or 400 px
 * (Payments), sticky so it stays in view as the list scrolls; below 1280 it
 * sits in the page flow above the table, full width. It is never a panel
 * over the page. While it is open the table keeps its key columns
 * (`visibleFields(…, { quickLook: true })`). `fullRecord` is the footer link
 * to the record's own page. `useQuickLook` wires a list's rows to `?sel=`:
 * a row links to its quick look, clicking the open row closes it, and closing
 * hands focus back to the row.
 *
 * On a phone a row pushes the record instead (`useQuickLook` gives the
 * record's link). A `?sel=` link opened on a phone still shows the record as
 * a full-height sheet over the list (#717 XC-07); closing the sheet calls
 * `onClose`, which clears `?sel=`.
 */
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { ArrowRight, X } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { Sheet } from '../Sheet'
import { useHigLabels } from '../hig/labels'
import { isModifiedClick } from '../data-table/row-href'

/** The card's width beside the table at 1280 and up. */
export type QuickLookWidth = 384 | 400

const WIDTH: Record<QuickLookWidth, string> = {
  384: 'xl:grid-cols-[minmax(0,1fr)_24rem]',
  400: 'xl:grid-cols-[minmax(0,1fr)_25rem]',
}

export interface QuickLookPanelProps {
  /** Accessible name, e.g. "Invoice quick look". */
  label: string
  /**
   * The record's id or name, shown first. Leave it out when `top` opens with
   * the record's own heading: `top` then takes the first line, beside the
   * status and the close button.
   */
  title?: ReactNode
  /** A status word or chip beside the title. */
  status?: ReactNode
  onClose: () => void
  /** @default the HIG "Close" */
  closeLabel?: string
  /** Called after Esc or the close button, so the opener can take focus back. */
  returnFocus?: () => void
  /** Headline content under the title (amount, who, meter). */
  top?: ReactNode
  /** Blocks of detail. */
  children?: ReactNode
  /** The panel's actions, under the detail. */
  actions?: ReactNode
  /** A last line, such as a link to the full record. */
  footer?: ReactNode
  /** The footer link to the record's own page ("Open profile →"); a plain click stays in the app. */
  fullRecord?: { href: string; label: string; onOpen?: () => void }
  className?: string
}

export function QuickLookPanel({ label, title, status, onClose, closeLabel: closeLabelProp, returnFocus, top, children, actions, footer, fullRecord, className }: QuickLookPanelProps) {
  const isPhone = useIsPhone()
  const higLabels = useHigLabels()
  const closeLabel = closeLabelProp ?? higLabels.close
  const recordLink = fullRecord ? <FullRecordLink {...fullRecord} /> : null
  const last = footer ?? recordLink
  const close = () => {
    onClose()
    returnFocus?.()
  }
  const closeRef = useRef(close)
  closeRef.current = close
  // Esc closes the panel wherever focus is (the row that opened it keeps
  // focus), unless a dialog is open on top of the page. The phone sheet is
  // that dialog, and closes itself.
  useEffect(() => {
    if (isPhone) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isPhone])
  const closeButton = (
    <button
      type="button"
      onClick={close}
      aria-label={closeLabel}
      className={cn(
        'grid h-7 w-7 shrink-0 place-items-center rounded-md text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
        isPhone && '-me-2 -mt-2 h-11 w-11',
        focusRing,
      )}
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  )
  const body = (
    <>
      <div className="flex flex-col gap-3 bg-[rgb(var(--background-primary))] px-5 pb-4 pt-3.5">
        {title === undefined ? (
          <div className="flex items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-3">{top}</div>
            {status}
            {closeButton}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span className="min-w-0 truncate font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">{title}</span>
              <span className="flex-1" />
              {status}
              {closeButton}
            </div>
            {top}
          </>
        )}
      </div>
      {(children || actions || last) && (
        <div className="flex flex-col gap-4 px-5 py-4">
          {children}
          {actions && <div className={cn('flex items-center gap-2', isPhone ? 'flex-wrap' : 'flex-nowrap')}>{actions}</div>}
          {last}
        </div>
      )}
    </>
  )
  if (isPhone) {
    return (
      <Sheet open onClose={close} ariaLabel={label} height="full" padded={false} bodyClassName="bg-[rgb(var(--background-secondary))]">
        {body}
      </Sheet>
    )
  }
  return (
    <aside
      aria-label={label}
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] shadow-lg',
        className,
      )}
    >
      {body}
    </aside>
  )
}

/** A titled block of detail inside QuickLookPanel, with an optional action beside the title. */
export function QuickLookBlock({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const heading = <h3 className="text-xs font-bold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{title}</h3>
  return (
    <section className="flex flex-col gap-1.5">
      {aside ? (
        <div className="flex items-center justify-between gap-2">
          {heading}
          {aside}
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  )
}

/** One line of a block: a name with an optional quiet line under it, and a value on the right. */
export function QuickLookLine({ label, sub, value, strong = false }: { label: ReactNode; sub?: ReactNode; value?: ReactNode; strong?: boolean }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 text-sm', strong ? 'font-bold text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-primary))]')}>
      <span className="min-w-0">
        <span className="block">{label}</span>
        {sub && <span className="block font-mono text-xs font-normal text-[rgb(var(--text-tertiary))]">{sub}</span>}
      </span>
      {value !== undefined && <span className="shrink-0 tabular-nums">{value}</span>}
    </div>
  )
}

function FullRecordLink({ href, label, onOpen }: { href: string; label: string; onOpen?: () => void }) {
  const onClick = onOpen
    ? (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.defaultPrevented || isModifiedClick(event)) return
        event.preventDefault()
        onOpen()
      }
    : undefined
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn('inline-flex items-center gap-1 self-start rounded text-sm font-semibold text-[rgb(var(--text-primary))] no-underline hover:underline', focusRing)}
    >
      {label}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </a>
  )
}

export interface QuickLookFrameProps {
  /** The QuickLookPanel, or nothing when no row is open. */
  panel?: ReactNode
  /** @default 384 (Students); 400 for Payments */
  width?: QuickLookWidth
  /** The table. */
  children: ReactNode
  className?: string
}

/**
 * The list and its quick look in the page: beside the table at 1280 and up
 * (sticky, so the card stays in view), above it in the page flow below 1280.
 */
export function QuickLookFrame({ panel, width = 384, children, className }: QuickLookFrameProps) {
  const open = panel !== undefined && panel !== null && panel !== false
  return (
    <div data-quick-look={open ? 'open' : 'closed'} className={cn(open ? cn('grid grid-cols-1 items-start gap-4', WIDTH[width]) : 'flex flex-col', className)}>
      {open && (
        <div data-quick-look-slot="" className="min-w-0 xl:sticky xl:top-4 xl:order-last xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto">
          {panel}
        </div>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  )
}
