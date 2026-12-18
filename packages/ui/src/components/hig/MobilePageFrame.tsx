/**
 * MobilePageFrame — the frame of every phone screen in a module
 * (#717 spec §3.1, #756 §5). On tablet and desktop it renders `desktopHeader`
 * and the children unchanged, so a module adopts it without touching its
 * desktop layout.
 *
 * Phone, upright (#756 §5, boards D3, D7, L4): the grouped page background;
 * the glass top bar (TopBar), which on a pushed screen carries
 * "‹ {previous screen}" from the first frame; a lean large title at 28 / 34
 * (26 / 32 under a 13 / 600 line on a pushed screen) that scrolls away under
 * the bar; a sticky accessory (the list toolbar) that joins the bar's glass
 * when stuck (the shell's scroll owner marks it); the content; the bottom bar
 * (StickySaveBar) last.
 * A phone on its side keeps the 44px back row and the 30px title. Bars inside
 * it must not sit under an ancestor with overflow or transform, or `sticky`
 * stops working.
 *
 * `chrome` tells the shell which kind of screen this is (#717 plan §1.3), so a
 * page never shows the shell header above its own bar. A pushed screen also
 * publishes its primary action, and at most one secondary, for the dock.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft } from 'lucide-react'
import {
  getPhoneChromeSlot,
  getShellTaskBar,
  publishPhoneChrome,
  subscribePhoneChrome,
  type PhoneChrome,
  type PhoneChromeAction,
  type PhoneChromeHandle,
  type PhoneChromeKind,
  type PhoneChromeTask,
} from '@edforge/config/phone-chrome'
import { cn, focusRingInset } from '../../utils'
import { useIsPhone, useIsPhonePortrait } from '../../hooks/useBreakpoint'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useShellScroll, useShellScrollPart } from '../../hooks/useShellScroll'
import { TopBar } from './TopBar'
import { usePageActions, type BarAction } from './BarActions'
import { Button } from '../Button'
import { ErrorState } from '../states/ErrorState'
import { useHigLabels } from './labels'

export interface MobilePageBack {
  /** The previous screen's name ("Students"), never just "Back". */
  label: string
  href?: string
  onPress?: () => void
  /** Show the ‹ chevron. Off for "Cancel" on a focused screen. @default true */
  chevron?: boolean
}

export interface MobilePageFrameProps {
  /**
   * The screen's name. Always the page's <h1>. A pushed screen whose record
   * is still on its way passes '' with `state="loading"`: upright, its bar and
   * a title placeholder show from the first frame (SH-5).
   */
  title: string
  /**
   * The kind of phone screen.
   * `root`: the shell header shows the title as the page's h1, alone (#756
   * §5); on its side the phone also shows `trailing` there. The frame draws
   * no bar or title (`subtitle` is not drawn).
   * `pushed`: the frame draws its own bar and the shell header hides.
   * Absent: `pushed` when `back` is set (#752 UI-14: one bar per screen),
   * otherwise the shell keeps its own header.
   */
  chrome?: PhoneChromeKind
  /**
   * Hide the tab bar while this screen shows (a task, a sub-page of a record).
   * Defaults to true when `bottomBar` is set. Only a frame that declares
   * `chrome` or sets this prop tells the shell.
   */
  hideTabBar?: boolean
  /**
   * `large` (default): a 30px bold title that scrolls away.
   * `hidden`: a screen-reader-only h1, for root screens whose name the shell
   * already shows, and for pushed screens whose name sits in the 44pt bar
   * (settings and setup: no big titles, #1264). `subtitle` stays as a quiet line.
   * `content`: a pushed screen whose own head is its h1 and registers as the
   * shell's title part (a table's record, `RecordHead`): the frame draws no
   * title, and the bar shows the name once that head is under it.
   */
  titleDisplay?: 'large' | 'hidden' | 'content'
  /** One line of context in plain words, e.g. "Class 5 A · Today". */
  subtitle?: ReactNode
  /** Pushed screens only: a sticky 44px row "‹ {label}". */
  back?: MobilePageBack
  /**
   * Beside the large title, top-aligned: the person's avatar, the school's
   * monogram. The title wraps next to it. Ignored on `chrome: 'root'`.
   */
  leading?: ReactNode
  /**
   * At most one control at the trailing edge: an IconButton or a MoreMenu.
   * Not drawn on an upright root screen, whose title stands alone (#756 §5).
   */
  trailing?: ReactNode
  /** Sticky under the title: a SearchBar, or a SegmentedControl of ≤ 3 views. */
  accessory?: ReactNode
  /** A StickySaveBar, pinned to the bottom of the content pane. */
  bottomBar?: ReactNode
  /** Whole-screen state: skeleton rows while loading, an error with retry. */
  state?: 'ready' | 'loading' | 'error'
  onRetry?: () => void
  errorTitle?: string
  /**
   * Pushed screens: the one action the dock shows as its pill ("Take
   * attendance"), and at most one secondary circle. Published through
   * `@edforge/config/phone-chrome`; the frame draws neither.
   */
  primaryAction?: PhoneChromeAction
  secondaryAction?: PhoneChromeAction
  /**
   * A task screen (FS-8): the short title, Cancel and (phone, no save bar) the
   * one filled button for the shell's task bar. Published; the frame draws none.
   */
  task?: PhoneChromeTask
  /**
   * Root screens: the actions the shell's top bar carries (FS-7, kit `.pact`):
   * on a phone at the bar's end, on a tablet in the hand in the head once the
   * title is under it. Published on every device (`usePageActions`); the frame
   * draws none, and on a phone `trailing` steps aside for them.
   */
  barActions?: BarAction[]
  /** Tablet/desktop only: the existing header (PageHeader, PageHero, …). */
  desktopHeader?: ReactNode
  className?: string
  children: ReactNode
}

/** While mounted, publish the screen's chrome; null publishes nothing. */
function usePublishedChrome(value: PhoneChrome | null) {
  const handle = useRef<PhoneChromeHandle | null>(null)
  useLayoutEffect(() => {
    if (!value) {
      handle.current?.release()
      handle.current = null
    } else if (handle.current) {
      handle.current.update(value)
    } else {
      handle.current = publishPhoneChrome(value)
    }
  })
  useLayoutEffect(
    () => () => {
      handle.current?.release()
      handle.current = null
    },
    [],
  )
}

/**
 * Where the shell draws a task screen's bar (FS-8): an upright phone, and a
 * tablet held in the hand (touch, no hover). A desktop keeps its top bar and
 * the page's own Cancel.
 */
export function useShellTaskBarShown(): boolean {
  const portrait = useIsPhonePortrait()
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return portrait || (!phone && touch)
}

export interface TaskFrame {
  /** The task's short name, shown in the shell's task bar from the first frame: "Add staff". */
  title: string
  /** Leaves the task (ask first when there is unsaved work). Default: back. */
  onCancel?: () => void
  /** Phone only, when the task has no save bar: its one filled button. */
  done?: PhoneChromeAction
}

/**
 * A task screen that draws its own page (not MobilePageFrame) names itself to
 * the shell's task bar. Returns true while the shell's bar shows, so the page
 * leaves out its own Cancel (one Cancel per screen).
 */
export function useTaskFrame(task: TaskFrame): boolean {
  const shown = useShellTaskBarShown()
  usePublishedChrome(shown ? { title: task.title, hideTabBar: true, task: { title: task.title, onCancel: task.onCancel, done: task.done } } : null)
  return shown
}

const SCROLLABLE = /(auto|scroll|overlay)/

/** The element that scrolls `el`: its nearest scrolling ancestor, else the shell's content pane. */
function scrollContainerOf(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (SCROLLABLE.test(getComputedStyle(node).overflowY)) return node
  }
  return el.closest<HTMLElement>('#main-content')
}

/** True when `ref`'s element starts at the very top of its scroll container (no shell header above it). */
function useAtScrollTop(ref: RefObject<HTMLElement | null>, enabled: boolean): boolean {
  const [atTop, setAtTop] = useState(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const container = scrollContainerOf(el)
    const offset = el.getBoundingClientRect().top - (container?.getBoundingClientRect().top ?? 0) + (container?.scrollTop ?? 0)
    setAtTop(offset < 1)
  }, [ref, enabled])
  return atTop
}

export function MobilePageFrame({
  title,
  chrome: chromeProp,
  hideTabBar,
  titleDisplay = 'large',
  subtitle,
  back,
  leading,
  trailing: trailingProp,
  accessory,
  bottomBar,
  state = 'ready',
  onRetry,
  errorTitle,
  primaryAction,
  secondaryAction,
  task,
  barActions,
  desktopHeader,
  className,
  children,
}: MobilePageFrameProps) {
  const isPhone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const taskBar = useShellTaskBarShown()
  const labels = useHigLabels()
  const chrome = chromeProp ?? (back ? 'pushed' : undefined)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const topRef = useRef<HTMLSpanElement>(null)
  const [collapsedRow, setCollapsedRow] = useState(false)
  const root = chrome === 'root'
  const pushed = chrome === 'pushed'
  const large = titleDisplay === 'large' && !root
  const actionsInBar = usePageActions(pushed ? null : barActions)
  const trailing = actionsInBar && isPhone ? undefined : trailingProp
  // On a task screen the shell's task bar carries the title and Cancel (FS-8): the frame draws neither.
  const shellTask = useSyncExternalStore(subscribePhoneChrome, getShellTaskBar, () => false)
  const frameTask = task ?? (shellTask ? { title, onCancel: back?.onPress } : undefined)
  // A tablet in the hand publishes a task for the shell's task bar, and a pushed screen for its head's
  // back pill and the dock's actions, as on a phone (kit `ipadHead()`, `dock()` pushed).
  const tablet = taskBar && !isPhone
  usePublishedChrome(
    (isPhone && (chrome !== undefined || hideTabBar !== undefined || frameTask !== undefined)) || (tablet && (frameTask !== undefined || (pushed && back !== undefined)))
      ? {
          chrome,
          title,
          hideTabBar: hideTabBar ?? bottomBar !== undefined,
          accessory: accessory !== undefined || undefined,
          primaryAction: pushed ? primaryAction : undefined,
          secondaryAction: pushed ? secondaryAction : undefined,
          pageBack: tablet && pushed ? back : undefined,
          task: frameTask,
        }
      : null,
  )
  // On its side, the shell's root header keeps a slot for `trailing` and shows the title as the h1.
  const slot = useSyncExternalStore(subscribePhoneChrome, getPhoneChromeSlot, () => null)
  // Upright: the bar carries the name once the large title is under it (the
  // shell's one scroll owner decides, FS-5). A root screen's title is in the
  // shell header above the frame and registers there.
  const titled = useShellScroll((s) => s.titled)
  useShellScrollPart('title', titleRef, isPhone && portrait && large)
  const atTop = useAtScrollTop(topRef, isPhone && portrait && !root && !pushed)

  // On its side the phone keeps the back row, whose compact title follows the large one.
  useEffect(() => {
    const el = titleRef.current
    if (!isPhone || portrait || !large || !el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setCollapsedRow(!entry.isIntersecting), { threshold: 0 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isPhone, portrait, large])

  if (!isPhone) {
    return (
      <>
        {desktopHeader}
        {children}
      </>
    )
  }

  const body = (
    // A pushed screen's floating action sits over the bottom of the page: leave room so the last rows can scroll clear of it (#1069).
    <div className={cn('flex flex-1 flex-col gap-5 px-4', titleDisplay === 'content' ? 'pt-0' : 'pt-3', pushed && (primaryAction || secondaryAction) ? 'pb-28' : 'pb-8')}>
      {state === 'error' ? (
        <ErrorState
          size="card"
          title={errorTitle}
          action={onRetry ? <Button variant="secondary" onClick={onRetry}>{labels.tryAgain}</Button> : undefined}
        />
      ) : state === 'loading' ? (
        <div aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only" role="status">
            {labels.loading}
          </span>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} aria-hidden="true" className="h-15 animate-pulse rounded-xl bg-[rgb(var(--background-secondary))]" />
          ))}
        </div>
      ) : (
        children
      )}
    </div>
  )

  if (portrait) {
    return (
      <div className={cn('flex min-h-full flex-col bg-[rgb(var(--background-primary))]', className)}>
        <span ref={topRef} aria-hidden="true" data-frame-top="" className="block h-0" />
        {shellTask ? null : pushed ? (
          <TopBar title={title} titled={titled || (!large && titleDisplay !== 'content')} back={back} trailing={trailing} />
        ) : (
          !root && large && <TopBar title={title} titled={titled} overlay />
        )}

        {root || shellTask ? null : pushed && large ? (
          <div className="flex items-start gap-3 px-4 pt-1">
            {leading && <div className="flex-none">{leading}</div>}
            <div className="min-w-0 flex-1">
              {subtitle && <div className="text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))]">{subtitle}</div>}
              <h1 ref={titleRef} className="ef-display m-0 mt-0.5 text-phone-title2 leading-8 text-[rgb(var(--text-primary))]">
                {title || <span aria-hidden="true" data-title-placeholder="" className="inline-block h-6 w-40 animate-pulse rounded-md bg-[rgb(var(--background-tertiary))] align-middle" />}
              </h1>
            </div>
          </div>
        ) : large ? (
          <div
            className={cn('flex items-start gap-3 px-4 pb-2', atTop ? 'pt-[calc(var(--safe-top)+4px)]' : 'pt-1')}
          >
            {leading && <div className="flex-none">{leading}</div>}
            <div className="min-w-0 flex-1">
              <h1 ref={titleRef} className="ef-ltitle">
                {title}
              </h1>
              {subtitle && <div className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{subtitle}</div>}
            </div>
            {trailing && <div className="flex-none pt-0.5">{trailing}</div>}
          </div>
        ) : (
          <>
            {titleDisplay !== 'content' && <h1 className="sr-only">{title}</h1>}
            {!pushed && trailing && <div className="flex justify-end px-2 pt-1">{trailing}</div>}
            {subtitle && <div className="px-4 pt-1 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{subtitle}</div>}
          </>
        )}

        {accessory && (
          <div
            data-accessory=""
            // On the page ground with no fill of its own, so once stuck under the bar it joins the
            // bar's glass (L4, R-45). The 6 above is paid back by the same margin: sticky pins the
            // padding edge, so the field sits 6 below it and does not drop when it pins (QA 8).
            className="sticky top-[calc(var(--safe-top)+52px)] z-20 -mt-1.5 px-4 pt-1.5 pb-1"
          >
            {accessory}
          </div>
        )}

        {body}

        {/* The shell's toaster keeps its toasts above this bar (SH-6). */}
        {bottomBar !== undefined && (
          <div data-bottom-bar="" className="contents">
            {bottomBar}
          </div>
        )}
      </div>
    )
  }

  const onBack = back?.onPress
    ? (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        back.onPress?.()
      }
    : undefined

  return (
    <div className={cn('flex min-h-full flex-col bg-[rgb(var(--background-primary))]', className)}>
      {back && !root && (
        <div
          className={cn(
            'sticky top-0 z-20 grid h-11 grid-cols-[1fr_auto_1fr] items-center bg-[rgb(var(--background-primary)/0.92)] px-1 backdrop-blur',
            'border-b transition-colors',
            collapsedRow ? 'border-[rgb(var(--border-primary)/0.15)]' : 'border-transparent',
          )}
        >
          {back.href !== undefined ? (
            <a
              href={back.href}
              onClick={onBack}
              className={cn('flex h-11 min-w-11 items-center gap-0.5 justify-self-start rounded-lg pe-2 ps-1 text-base font-medium text-[rgb(var(--tint))] no-underline', back.chevron === false && 'ps-3', focusRingInset)}
            >
              {back.chevron !== false && <ChevronLeft aria-hidden="true" className="h-6 w-6" />}
              <span className="truncate">{back.label}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={back.onPress}
              className={cn('flex h-11 min-w-11 items-center gap-0.5 justify-self-start rounded-lg border-0 bg-transparent pe-2 ps-1 text-base font-medium text-[rgb(var(--tint))]', back.chevron === false && 'ps-3', focusRingInset)}
            >
              {back.chevron !== false && <ChevronLeft aria-hidden="true" className="h-6 w-6" />}
              <span className="truncate">{back.label}</span>
            </button>
          )}
          <span
            aria-hidden="true"
            className={cn(
              'max-w-[50vw] truncate text-base font-semibold text-[rgb(var(--text-primary))] transition-opacity motion-reduce:transition-none',
              collapsedRow || !large ? 'opacity-100' : 'opacity-0',
            )}
          >
            {title}
          </span>
          <span className="justify-self-end">{trailing}</span>
        </div>
      )}

      {root && slot ? (
        trailing && createPortal(trailing, slot)
      ) : large ? (
        <div className={cn('flex items-start gap-3 px-4 pb-1', back ? 'pt-1' : 'pt-3')}>
          {leading && <div className="flex-none">{leading}</div>}
          <div className="min-w-0 flex-1">
            <h1 ref={titleRef} className="large-title m-0 text-[rgb(var(--text-primary))]">
              {title}
            </h1>
            {subtitle && <div className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{subtitle}</div>}
          </div>
          {!back && trailing && <div className="flex-none pt-1">{trailing}</div>}
        </div>
      ) : (
        <>
          {titleDisplay !== 'content' && <h1 className="sr-only">{title}</h1>}
          {!back && trailing && <div className="flex justify-end px-2 pt-1">{trailing}</div>}
          {!root && subtitle && <div className="px-4 pt-1 text-sm text-[rgb(var(--text-secondary))]">{subtitle}</div>}
        </>
      )}

      {accessory && (
        <div className={cn('sticky z-10 bg-[rgb(var(--background-primary))] px-4 py-2', back && !root ? 'top-11' : 'top-0')}>{accessory}</div>
      )}

      {body}

      {bottomBar}
    </div>
  )
}
