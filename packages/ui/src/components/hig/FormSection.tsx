/**
 * FormSection + StickySaveBar — phone forms and task screens (#717 spec §3.5).
 *
 * FormSection: an inset group of stacked fields (label above, full width,
 * 16px on phones) with a header, a footer that says what the fields affect,
 * and a section-level error for server refusals.
 *
 * StickySaveBar: a floating glass pill over the bottom of the content pane
 * (the kit's `.savebar`), with a spacer in the page's flow so it never covers
 * the last row. Inside a Sheet use the sheet's `footer`.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { cn } from '../../utils'
import { Button } from '../Button'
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

type SaveBarDevice = 'phone' | 'ipad' | 'desktop'

/** A phone; a tablet in the hand (touch, no hover); or a desktop, a tablet with a pointer included. */
function useSaveBarDevice(): SaveBarDevice {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone ? 'phone' : touch ? 'ipad' : 'desktop'
}

/** The content pane's left and right edges, so the floating bar sits over the content, never over the sidebar. */
function usePaneEdges(bar: RefObject<HTMLElement | null>, shown: boolean): { left: number; right: number } | null {
  const [edges, setEdges] = useState<{ left: number; right: number } | null>(null)
  useLayoutEffect(() => {
    if (!shown) return
    const pane = bar.current?.closest('#main-content') ?? document.getElementById('main-content')
    const read = () => {
      const r = pane?.getBoundingClientRect()
      const next = r && r.width > 0 ? { left: Math.round(r.left), right: Math.round(window.innerWidth - r.right) } : null
      setEdges((prev) => (prev && next && prev.left === next.left && prev.right === next.right ? prev : next))
    }
    read()
    window.addEventListener('resize', read)
    const observer = pane && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null
    if (pane) observer?.observe(pane)
    return () => {
      window.removeEventListener('resize', read)
      observer?.disconnect()
    }
  }, [bar, shown])
  return edges
}

/** Where the pill floats (the kit's `.savebar`): phone 10px in and 28px up; iPad 560px, centred; desktop 32px in from the pane, 20px up. */
function pillPlace(device: SaveBarDevice, edges: { left: number; right: number } | null, lift: number): CSSProperties {
  const left = edges?.left ?? 0
  const right = edges?.right ?? 0
  const up = (px: number) => (lift > 0 ? `${lift + 10}px` : `calc(${px}px + var(--content-safe-bottom, 0px))`)
  if (device === 'ipad') return { left: `calc(${left}px + (100vw - ${left + right}px - 560px) / 2)`, width: 560, bottom: up(28) }
  if (device === 'desktop') return { left: left + 32, right: right + 32, bottom: up(20) }
  return { left: left + 10, right: right + 10, bottom: up(28) }
}

/**
 * The save bar of a task screen or an edit form (FS-8, the kit's `.savebar`):
 * a floating frosted-glass pill, the summary beside one filled button that
 * names the result (P-2, P-4). A spacer in the page's flow keeps the last row
 * clear of it, and its height is published as `--ef-savebar-h` for anything
 * else that floats over the page. With the soft keyboard up it rides above
 * the keyboard.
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
  const device = useSaveBarDevice()
  const edges = usePaneEdges(bar, shown)
  if (!shown) return null
  const desktop = device === 'desktop'

  return (
    <>
      {/* The page's room for the pill: its height plus the gap under it. */}
      <div aria-hidden="true" data-save-bar-room="" className="h-[calc(var(--ef-savebar-h,72px)+2.5rem+var(--content-safe-bottom,0px))] flex-none" />
    <div
      ref={bar}
      data-save-bar=""
      data-device={device}
      style={pillPlace(device, edges, lift)}
      className={cn(
        'ef-glass fixed z-20 flex flex-wrap items-center gap-x-2.5 gap-y-2 p-2',
        // In px, not rounded-full: at large text the pill is several rows tall.
        desktop ? 'rounded-[var(--radius-lg)]' : 'rounded-[32px]',
        className,
      )}
    >
      {(summary || status) && (
        <div
          className={cn(
            'flex min-w-0 flex-1 basis-32 flex-wrap items-baseline gap-x-3 gap-y-0.5 pl-2.5 text-sm leading-[1.125rem] text-[rgb(var(--text-secondary))]',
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
      {/* With a second button or a switch, the button wraps to its own row rather than run off the screen. */}
      <div className={cn('flex max-w-full min-w-0 items-center justify-end gap-2', (secondary || leading) && 'flex-wrap', summary || status ? 'ml-auto flex-none' : 'flex-1')}>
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
          className={cn('h-auto min-w-0 px-5.5 py-2 text-base whitespace-normal md:min-w-44', secondary || leading ? 'flex-auto' : 'flex-1', desktop ? 'min-h-11 rounded-[var(--radius-md)]' : 'min-h-12 rounded-full')}
        >
          {primary.busy && primary.busyLabel ? primary.busyLabel : primary.label}
        </Button>
      </div>
    </div>
    </>
  )
}
