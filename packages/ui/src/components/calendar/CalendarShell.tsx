/**
 * CalendarShell — the calendar app's frame (#717 CK-03a, plan §4.1).
 * Desktop and iPad landscape: a collapsible sidebar (Create, mini month,
 * Calendars), the toolbar, then the view. iPad portrait: the sidebar opens as
 * a popover from the toolbar. Phone: a large title, then a segmented control
 * (Schedule | Day | Month) above the view; Calendars opens in a sheet from
 * `phoneActions`.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { PanelLeft } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { SegmentedControl } from '../Tabs'
import { useCalendarKitText } from './kit'

export type CalendarPhoneView = 'schedule' | 'day' | 'month'

export interface CalendarShellProps {
  /** Sidebar contents: Create, `MiniMonth`, `LayerList`. */
  sidebar?: ReactNode
  /** `CalendarToolbar`, shown on iPad and desktop. */
  toolbar?: ReactNode
  /** The view. */
  children: ReactNode
  /** Phone large title. @default "Calendar" */
  title?: ReactNode
  /** Phone line under the title: "Term 3 · 57 school days left". */
  subtitle?: ReactNode
  phoneView: CalendarPhoneView
  onPhoneViewChange: (view: CalendarPhoneView) => void
  /** Phone bar buttons: Calendars, search, "+". */
  phoneActions?: ReactNode
  /** Desktop sidebar shown; uncontrolled when left out. */
  sidebarOpen?: boolean
  onSidebarOpenChange?: (open: boolean) => void
  className?: string
}

const PHONE_VIEWS: readonly CalendarPhoneView[] = ['schedule', 'day', 'month']

export function CalendarShell({
  sidebar,
  toolbar,
  children,
  title,
  subtitle,
  phoneView,
  onPhoneViewChange,
  phoneActions,
  sidebarOpen,
  onSidebarOpenChange,
  className,
}: CalendarShellProps) {
  const text = useCalendarKitText()
  const breakpoint = useBreakpoint()
  const [ownOpen, setOwnOpen] = useState(true)
  const [popover, setPopover] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const open = sidebarOpen ?? ownOpen
  const setOpen = (next: boolean) => {
    if (sidebarOpen === undefined) setOwnOpen(next)
    onSidebarOpenChange?.(next)
  }
  const tablet = breakpoint === 'tablet'

  useEffect(() => {
    if (!popover) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setPopover(false)
      toggleRef.current?.focus()
    }
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!panelRef.current?.contains(target) && !toggleRef.current?.contains(target)) setPopover(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [popover])

  useEffect(() => {
    if (!tablet) setPopover(false)
  }, [tablet])

  if (breakpoint === 'phone') {
    return (
      <div data-layout="phone" className={cn('flex min-h-0 flex-col gap-3 px-4 pb-4', className)}>
        {phoneActions && <div className="-me-2 flex items-center justify-end gap-1">{phoneActions}</div>}
        <div>
          <h1 className="m-0 text-3xl font-bold leading-tight text-[rgb(var(--text-primary))]">
            {title ?? text.t('title', 'Calendar')}
          </h1>
          {subtitle && <p className="m-0 mt-0.5 text-base text-[rgb(var(--text-secondary))]">{subtitle}</p>}
        </div>
        <SegmentedControl
          aria-label={text.t('views.label', 'View')}
          className="w-full [&>button]:flex-1"
          tabs={PHONE_VIEWS.map((v) => ({ id: v, label: text.view(v) }))}
          value={phoneView}
          onChange={(v) => onPhoneViewChange(v as CalendarPhoneView)}
        />
        <div className="min-h-0 flex-1">{children}</div>
      </div>
    )
  }

  const sidebarShown = !tablet && open && !!sidebar
  const toggleLabel = tablet
    ? text.t('sidebar.show', 'Show sidebar')
    : open
      ? text.t('sidebar.hide', 'Hide sidebar')
      : text.t('sidebar.show', 'Show sidebar')

  return (
    <div data-layout={tablet ? 'tablet' : 'desktop'} className={cn('relative flex min-h-0 w-full', className)}>
      {sidebarShown && (
        <aside
          aria-label={text.t('sidebar.label', 'Calendar sidebar')}
          className="flex w-80 shrink-0 flex-col gap-6 overflow-y-auto border-e border-[rgb(var(--cal-separator))] p-5"
        >
          {sidebar}
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 px-5 py-4">
          {sidebar && (
            <button
              ref={toggleRef}
              type="button"
              aria-label={toggleLabel}
              aria-expanded={tablet ? popover : open}
              aria-controls={tablet && popover ? panelId : undefined}
              onClick={() => (tablet ? setPopover((p) => !p) : setOpen(!open))}
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]',
                focusRingInset,
              )}
            >
              <PanelLeft aria-hidden="true" className="h-5 w-5 rtl:-scale-x-100" />
            </button>
          )}
          <div className="min-w-0 flex-1">{toolbar}</div>
        </div>
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </div>
      {tablet && popover && sidebar && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={text.t('sidebar.label', 'Calendar sidebar')}
          className="absolute start-4 top-16 z-30 flex max-h-[80vh] w-80 flex-col gap-6 overflow-y-auto rounded-2xl border border-[rgb(var(--cal-separator))] bg-[rgb(var(--background-secondary))] p-5 shadow-popover"
        >
          {sidebar}
        </div>
      )}
    </div>
  )
}
