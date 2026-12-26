/**
 * CalendarShell — the calendar app's frame (#717 CK-03a, plan §4.1; Round 4
 * C-09). iPad and desktop: the toolbar, then the view across the whole width;
 * the mini month and the calendars list open in a popover from a "Calendars"
 * button that leads the toolbar (no fixed sidebar, so the month never loses
 * its columns to it). Phone: a large title, then a segmented control
 * (Schedule | Day | Month) above the view; Calendars opens in a sheet from
 * `phoneActions`.
 */
import { isValidElement, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { useBreakpoint } from '../../hooks/useBreakpoint'
import { SegmentedControl } from '../Tabs'
import { useCalendarKitText } from './kit'
import { CalendarToolbar, CONTROL_HIT } from './CalendarToolbar'
import { CalendarPanelTriggerContext } from './panel-context'

export type CalendarPhoneView = 'schedule' | 'day' | 'month'

export interface CalendarShellProps {
  /** The panel's contents: `MiniMonth`, `LayerList`. */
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
  className,
}: CalendarShellProps) {
  const text = useCalendarKitText()
  const breakpoint = useBreakpoint()
  const [popover, setPopover] = useState(false)
  // The panel opens under its button, wherever the toolbar wrapped it.
  const [panelTop, setPanelTop] = useState(64)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const phone = breakpoint === 'phone'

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
    if (phone) setPopover(false)
  }, [phone])

  if (breakpoint === 'phone') {
    return (
      <div data-layout="phone" className={cn('flex min-h-0 flex-col gap-3 px-4 pb-4', className)}>
        {phoneActions && <div className="-me-2 flex items-center justify-end gap-1">{phoneActions}</div>}
        <div>
          <h1 className="large-title m-0 text-[rgb(var(--text-primary))]">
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

  const panelLabel = text.t('panel.label', 'Month and calendars')
  const trigger = sidebar ? (
    <button
      ref={toggleRef}
      type="button"
      aria-expanded={popover}
      aria-controls={popover ? panelId : undefined}
      aria-haspopup="dialog"
      onClick={() => {
        const b = toggleRef.current
        if (b) setPanelTop(b.offsetTop + b.offsetHeight + 8)
        setPopover((p) => !p)
      }}
      data-calendar-panel-trigger=""
      className={cn(
        'flex h-10 shrink-0 items-center gap-2 rounded-lg border border-[rgb(var(--border-primary))] px-3 text-base font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]',
        popover && 'bg-[rgb(var(--background-tertiary))]',
        CONTROL_HIT,
        focusRingInset,
      )}
    >
      <CalendarDays aria-hidden="true" className="h-5 w-5 text-[rgb(var(--text-secondary))]" />
      {text.t('panel.button', 'Calendars')}
    </button>
  ) : null

  return (
    <div data-layout={breakpoint === 'tablet' ? 'tablet' : 'desktop'} className={cn('relative flex min-h-0 w-full', className)}>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="px-5 py-4">
          {/* CalendarToolbar draws the button among its controls; any other toolbar gets it above. */}
          {!(isValidElement(toolbar) && toolbar.type === CalendarToolbar) && trigger && <div className="mb-3">{trigger}</div>}
          <CalendarPanelTriggerContext.Provider value={trigger}>{toolbar}</CalendarPanelTriggerContext.Provider>
        </div>
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </div>
      {popover && sidebar && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={panelLabel}
          // allow-presentation-style: measured under the Calendars button
          style={{ top: panelTop }}
          className="absolute start-4 z-30 flex max-h-[80vh] w-80 flex-col gap-6 overflow-y-auto rounded-2xl border border-[rgb(var(--cal-separator))] bg-[rgb(var(--background-secondary))] p-5 shadow-popover"
        >
          {sidebar}
        </div>
      )}
    </div>
  )
}
