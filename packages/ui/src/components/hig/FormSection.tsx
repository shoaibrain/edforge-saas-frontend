/**
 * FormSection + StickySaveBar — phone forms and task screens (#717 spec §3.5).
 *
 * FormSection: an inset group of stacked fields (label above, full width,
 * 16px on phones) with a header, a footer that says what the fields affect,
 * and a section-level error for server refusals.
 *
 * StickySaveBar: pinned to the bottom of the content pane (`sticky`, never
 * `fixed`, so it sits above the shell's tab bar), clearing the home indicator
 * through `--content-safe-bottom`. Inside a Sheet use the sheet's `footer`.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cn } from '../../utils'
import { Button } from '../Button'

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
        <Heading id={headingId} className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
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
  /** `secondary`: muted while the action is not ready yet (it says what is missing). */
  tone?: 'primary' | 'secondary' | 'danger'
  /** The id of an element that explains the action, e.g. why it cannot run yet. */
  describedBy?: string
}

export interface StickySaveBarProps {
  primary: StickySaveBarAction
  /** A text button on the leading side, e.g. Discard. */
  secondary?: { label: string; onPress: () => void }
  /** A control before the buttons, e.g. an "Add another" switch on a create form. */
  leading?: ReactNode
  /** One line above the button: "38 present · 2 absent · 1 late". */
  summary?: ReactNode
  /** "Saved", "Unsaved changes", "Not saved: check your connection". */
  status?: ReactNode
  /** Status colour: neutral text, or the warning ink for unsaved/offline. @default 'neutral' */
  statusTone?: 'neutral' | 'warning' | 'success' | 'danger'
  /** `always` for task screens (attendance, marks); `dirty` for edit forms. @default 'always' */
  show?: 'always' | 'dirty'
  dirty?: boolean
  /**
   * The summary sits beside the button and wraps above it when the row is
   * too narrow (`stacked`). `inline`: from 768 px the summary never wraps
   * above the buttons (a desktop form's footer). @default 'stacked'
   */
  layout?: 'stacked' | 'inline'
  className?: string
}

const STATUS_TONE = {
  neutral: 'text-[rgb(var(--text-secondary))]',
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

/**
 * The save bar of a task screen or an edit form (FS-8): frosted glass pinned
 * to the bottom of the content, the summary line beside one filled button
 * that names the result (P-2, P-4). It sits in the page's flow, so it never
 * covers the last row, and publishes its height as `--ef-savebar-h` for
 * anything else that floats over the page. With the soft keyboard up, it
 * rides above the keyboard.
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
  layout = 'stacked',
  className,
}: StickySaveBarProps) {
  const inline = layout === 'inline'
  const statusId = useId()
  const bar = useRef<HTMLDivElement>(null)
  const shown = show !== 'dirty' || dirty
  useSaveBarHeight(bar, shown)
  const lift = useKeyboardLift()
  if (!shown) return null

  return (
    <div
      ref={bar}
      data-save-bar=""
      style={lift > 0 ? { transform: `translateY(-${lift}px)` } : undefined}
      className={cn(
        'ef-glass sticky bottom-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-none border-x-0 border-b-0',
        'px-4 pt-3 md:px-8 md:pt-3.5',
        lift > 0 ? 'pb-3' : 'pb-[calc(0.75rem+var(--content-safe-bottom))] md:pb-[calc(0.875rem+var(--content-safe-bottom))]',
        className,
      )}
    >
      {(summary || status) && (
        <div
          className={cn(
            'flex min-w-0 flex-1 basis-40 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm',
            inline && 'md:basis-0',
          )}
        >
          {summary && <span aria-live="polite" className="font-semibold text-[rgb(var(--text-primary))]">{summary}</span>}
          {status && (
            <span id={statusId} role="status" className={STATUS_TONE[statusTone]}>
              {status}
            </span>
          )}
        </div>
      )}
      <div className={cn('flex min-w-0 items-center gap-2', summary || status ? 'flex-none' : 'flex-1')}>
        {leading}
        {secondary && (
          <Button variant="ghost" size="lg" onClick={secondary.onPress} className="flex-none px-3">
            {secondary.label}
          </Button>
        )}
        <Button
          type={primary.type ?? 'button'}
          form={primary.form}
          size="lg"
          variant={primary.tone ?? 'primary'}
          onClick={primary.onPress}
          disabled={primary.disabled}
          isLoading={primary.busy}
          aria-describedby={[status ? statusId : '', primary.describedBy ?? ''].filter(Boolean).join(' ') || undefined}
          className="min-w-0 flex-1 md:min-w-44"
        >
          {primary.busy && primary.busyLabel ? primary.busyLabel : primary.label}
        </Button>
      </div>
    </div>
  )
}
