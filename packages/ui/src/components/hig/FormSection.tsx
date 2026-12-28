/**
 * FormSection + StickySaveBar — phone forms and task screens (#717 spec §3.5).
 *
 * FormSection: an inset group of stacked fields (label above, full width,
 * 16px on phones) with a header, a footer that says what the fields affect,
 * and a section-level error for server refusals.
 *
 * StickySaveBar: the kit's `.savebar` along the foot of the content pane, with
 * a spacer in the page's flow so it never covers the last row. Inside a Sheet
 * use the sheet's `footer`.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cn } from '../../utils'
import { usePaneLeft } from '../states/SaveBar'
import { useIsPhone } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'

export interface FormSectionProps {
  title?: ReactNode
  /** What these fields affect, in plain words. */
  footer?: ReactNode
  /** Section-level error, e.g. a server refusal. Fields keep their own errors. */
  error?: ReactNode
  /** Heading level of `title`. @default 2 */
  headingLevel?: 2 | 3
  className?: string
  children: ReactNode
}

export function FormSection({ title, footer, error, headingLevel = 2, className, children }: FormSectionProps) {
  const headingId = useId()
  const Heading = headingLevel === 3 ? 'h3' : 'h2'
  return (
    <section aria-labelledby={title ? headingId : undefined} className={cn('flex flex-col', className)}>
      {title && (
        <Heading id={headingId} className="ef-hig-section-header m-0 px-4 pb-1.5 font-semibold">
          {title}
        </Heading>
      )}
      <div className="flex flex-col gap-4 rounded-xl bg-[rgb(var(--background-secondary))] p-4">
        {error && (
          <p
            role="alert"
            className="m-0 rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2.5 text-sm leading-snug text-[rgb(var(--state-danger-fg))]"
          >
            {error}
          </p>
        )}
        {children}
      </div>
      {footer && <p className="m-0 px-4 pt-1.5 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{footer}</p>}
    </section>
  )
}

export interface StickySaveBarAction {
  label: string
  onPress?: () => void
  type?: 'button' | 'submit'
  /** The form this submit button belongs to, when it sits outside the form. */
  form?: string
  disabled?: boolean
  busy?: boolean
  /** E.g. "Saving…", announced while busy. */
  busyLabel?: string
  /** The id of an element that explains the action, e.g. why it cannot run yet. */
  describedBy?: string
}

export interface StickySaveBarProps {
  primary: StickySaveBarAction
  /** A text button on the leading side, e.g. Discard. */
  secondary?: { label: string; onPress: () => void }
  /** A control before the buttons, e.g. an "Add another" switch on a create form. */
  leading?: ReactNode
  /** The outcome, beside the button (above it on touch): "38 present · 2 absent · 1 late". */
  summary?: ReactNode
  /** "Saved", "Unsaved changes", "Not saved: check your connection". */
  status?: ReactNode
  /** Status colour: neutral text, or the warning ink for unsaved/offline. @default 'neutral' */
  statusTone?: 'neutral' | 'warning' | 'success' | 'danger'
  /** `always` for task screens (attendance, marks); `dirty` for edit forms. @default 'always' */
  show?: 'always' | 'dirty'
  dirty?: boolean
  className?: string
}

const STATUS_TONE = {
  neutral: '',
  warning: 'text-[rgb(var(--state-warning-fg))]',
  success: 'text-[rgb(var(--state-success-fg))]',
  danger: 'text-[rgb(var(--state-danger-fg))]',
} as const

/** The page's room for the save bar: its height, on the document as `--ef-savebar-h`, while it shows. */
function useSaveBarHeight(bar: RefObject<HTMLElement | null>, shown: boolean): void {
  useEffect(() => {
    const el = bar.current
    if (!shown || !el || typeof ResizeObserver === 'undefined') return
    const root = document.documentElement
    const set = () => root.style.setProperty('--ef-savebar-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    set()
    const observer = new ResizeObserver(set)
    observer.observe(el)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--ef-savebar-h')
    }
  }, [bar, shown])
}

/** How far the soft keyboard covers the bottom of the layout viewport, so the bar can ride above it. */
function useKeyboardLift(): number {
  const [lift, setLift] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const read = () => setLift(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    read()
    vv.addEventListener('resize', read)
    vv.addEventListener('scroll', read)
    return () => {
      vv.removeEventListener('resize', read)
      vv.removeEventListener('scroll', read)
    }
  }, [])
  return lift
}

type SaveBarDevice = 'phone' | 'ipad' | 'desktop'

/** A phone; a tablet in the hand (touch, no hover); or a desktop, a tablet with a pointer included. */
function useSaveBarDevice(): SaveBarDevice {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone ? 'phone' : touch ? 'ipad' : 'desktop'
}

/**
 * The save bar of a task screen or an edit form (BB-2, the kit's `.savebar`):
 * flat on the foot of the screen on its own scroll edge, the outcome beside one
 * filled button that names the result (P-2, P-4). On a phone and an iPad it is
 * the task dock: the outcome on its own row, the buttons as 54px pills (DK-16).
 * A spacer in the page's flow keeps the last row clear of it, and its height is
 * published as `--ef-savebar-h` for anything else that floats over the page.
 * With the soft keyboard up it rides above the keyboard.
 */
export function StickySaveBar({
  primary,
  secondary,
  leading,
  summary,
  status,
  statusTone = 'neutral',
  show = 'always',
  dirty = false,
  className,
}: StickySaveBarProps) {
  const statusId = useId()
  const bar = useRef<HTMLDivElement>(null)
  const shown = show !== 'dirty' || dirty
  useSaveBarHeight(bar, shown)
  const lift = useKeyboardLift()
  const device = useSaveBarDevice()
  const left = usePaneLeft(bar, shown)
  if (!shown) return null

  return (
    <>
      {/* The page's room for the bar. */}
      <div aria-hidden="true" data-save-bar-room="" className="h-[calc(var(--ef-savebar-h,72px)+1rem)] flex-none" />
      <div
        ref={bar}
        data-save-bar=""
        data-device={device}
        data-kb={lift > 0 ? '' : undefined}
        style={{ left: device === 'desktop' && left !== null ? left : undefined, bottom: lift > 0 ? lift : undefined }}
        className={cn('ef-savebar', className)}
      >
        {(summary || status) && (
          <div className="sum">
            {summary && <b aria-live="polite">{summary}</b>}
            {status && (
              <small id={statusId} role="status" className={STATUS_TONE[statusTone]}>
                {status}
              </small>
            )}
          </div>
        )}
        {leading}
        {secondary && (
          <button type="button" className="ef-btn plain" onClick={secondary.onPress}>
            {secondary.label}
          </button>
        )}
        <button
          type={primary.type ?? 'button'}
          form={primary.form}
          className="ef-btn filled"
          // Busy stays focusable, as Button's does: a disabled button drops the keyboard's place. It refuses the press itself.
          onClick={(event) => {
            if (primary.busy) event.preventDefault()
            else primary.onPress?.()
          }}
          disabled={primary.disabled}
          aria-busy={primary.busy || undefined}
          aria-disabled={(primary.busy && !primary.disabled) || undefined}
          aria-describedby={[status ? statusId : '', primary.describedBy ?? ''].filter(Boolean).join(' ') || undefined}
        >
          {primary.busy && <span className="ef-spin" aria-hidden="true" />}
          {primary.busy && primary.busyLabel ? primary.busyLabel : primary.label}
        </button>
      </div>
    </>
  )
}
