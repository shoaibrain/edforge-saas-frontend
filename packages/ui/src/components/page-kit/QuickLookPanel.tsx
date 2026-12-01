/**
 * The panel beside a list that shows one row without leaving the page
 * (`?sel=` in the URL). A paper-toned top for the record's headline, then
 * blocks of detail, then the actions. Esc closes it and hands focus back to
 * the row that opened it.
 *
 * On a phone there is no room beside the list, so the panel opens as a
 * full-height sheet over it (#717 XC-07); closing the sheet calls `onClose`,
 * which clears `?sel=`.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { Sheet } from '../Sheet'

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
  closeLabel: string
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
  className?: string
}

export function QuickLookPanel({ label, title, status, onClose, closeLabel, returnFocus, top, children, actions, footer, className }: QuickLookPanelProps) {
  const isPhone = useIsPhone()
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
      {(children || actions || footer) && (
        <div className="flex flex-col gap-4 px-5 py-4">
          {children}
          {actions && <div className={cn('flex items-center gap-2', isPhone ? 'flex-wrap' : 'flex-nowrap')}>{actions}</div>}
          {footer}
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
