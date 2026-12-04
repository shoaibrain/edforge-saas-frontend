/**
 * MobilePageFrame — the frame of every phone screen in a module
 * (#717 spec §3.1). On tablet and desktop it renders `desktopHeader` and the
 * children unchanged, so a module adopts it without touching its desktop
 * layout.
 *
 * Phone: the grouped page background, an optional sticky 44px back row
 * ("‹ Students"), a 30px large title that scrolls away (its compact copy then
 * fades into the back row), a sticky accessory (search, segments), the content,
 * and the bottom bar (StickySaveBar) last. Bars inside it must not sit under an
 * ancestor with overflow or transform, or `sticky` stops working.
 *
 * `chrome` tells the shell which kind of screen this is (#717 plan §1.3), so a
 * page never shows the shell header above its own bar.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft } from 'lucide-react'
import {
  getPhoneChromeSlot,
  publishPhoneChrome,
  subscribePhoneChrome,
  type PhoneChrome,
  type PhoneChromeHandle,
  type PhoneChromeKind,
} from '@edforge/config/phone-chrome'
import { cn, focusRingInset } from '../../utils'
import { useIsPhone } from '../../hooks/useBreakpoint'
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
  /** The screen's name. Always the page's <h1>. */
  title: string
  /**
   * The kind of phone screen.
   * `root`: the shell header shows `caption`, the title as the page's h1, and
   * `trailing`; the frame draws no bar or title (`subtitle` is not drawn).
   * `pushed`: the frame draws its own bar and the shell header hides.
   * Absent: `pushed` when `back` is set (#752 UI-14: one bar per screen),
   * otherwise the shell keeps its own header.
   */
  chrome?: PhoneChromeKind
  /** Root screens: the line above the shell's large title, e.g. "Hillside School · year 2083". */
  caption?: string
  /**
   * Hide the tab bar while this screen shows (a task, a sub-page of a record).
   * Defaults to true when `bottomBar` is set. Only a frame that declares
   * `chrome` or sets this prop tells the shell.
   */
  hideTabBar?: boolean
  /**
   * `large` (default): a 30px bold title that scrolls away.
   * `hidden`: a screen-reader-only h1, for root screens whose name the shell
   * already shows.
   */
  titleDisplay?: 'large' | 'hidden'
  /** One line of context in plain words, e.g. "Class 5 A · Today". */
  subtitle?: ReactNode
  /** Pushed screens only: a sticky 44px row "‹ {label}". */
  back?: MobilePageBack
  /**
   * Beside the large title, top-aligned: the person's avatar, the school's
   * monogram. The title wraps next to it. Ignored on `chrome: 'root'`.
   */
  leading?: ReactNode
  /** At most one control at the trailing edge: an IconButton or a MoreMenu. */
  trailing?: ReactNode
  /** Sticky under the title: a SearchBar, or a SegmentedControl of ≤ 3 views. */
  accessory?: ReactNode
  /** A StickySaveBar, pinned to the bottom of the content pane. */
  bottomBar?: ReactNode
  /** Whole-screen state: skeleton rows while loading, an error with retry. */
  state?: 'ready' | 'loading' | 'error'
  onRetry?: () => void
  errorTitle?: string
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

export function MobilePageFrame({
  title,
  chrome: chromeProp,
  caption,
  hideTabBar,
  titleDisplay = 'large',
  subtitle,
  back,
  leading,
  trailing,
  accessory,
  bottomBar,
  state = 'ready',
  onRetry,
  errorTitle,
  desktopHeader,
  className,
  children,
}: MobilePageFrameProps) {
  const isPhone = useIsPhone()
  const labels = useHigLabels()
  const chrome = chromeProp ?? (back ? 'pushed' : undefined)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  const root = chrome === 'root'
  const large = titleDisplay === 'large' && !root
  usePublishedChrome(
    isPhone && (chrome !== undefined || hideTabBar !== undefined)
      ? { chrome, title, caption, hideTabBar: hideTabBar ?? bottomBar !== undefined }
      : null,
  )
  // The shell's root header keeps a slot for `trailing` and shows the title as the h1.
  const slot = useSyncExternalStore(subscribePhoneChrome, getPhoneChromeSlot, () => null)

  useEffect(() => {
    const el = titleRef.current
    if (!isPhone || !large || !el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setCollapsed(!entry.isIntersecting), { threshold: 0 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isPhone, large])

  if (!isPhone) {
    return (
      <>
        {desktopHeader}
        {children}
      </>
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
            collapsed ? 'border-[rgb(var(--border-primary)/0.15)]' : 'border-transparent',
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
              collapsed || !large ? 'opacity-100' : 'opacity-0',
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
            <h1 ref={titleRef} className="m-0 text-3xl font-bold leading-tight tracking-tight text-[rgb(var(--text-primary))]">
              {title}
            </h1>
            {subtitle && <div className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{subtitle}</div>}
          </div>
          {!back && trailing && <div className="flex-none pt-1">{trailing}</div>}
        </div>
      ) : (
        <>
          <h1 className="sr-only">{title}</h1>
          {!back && trailing && <div className="flex justify-end px-2 pt-1">{trailing}</div>}
        </>
      )}

      {accessory && (
        <div className={cn('sticky z-10 bg-[rgb(var(--background-primary))] px-4 py-2', back && !root ? 'top-11' : 'top-0')}>{accessory}</div>
      )}

      <div className="flex flex-1 flex-col gap-5 px-4 pb-8 pt-3">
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

      {bottomBar}
    </div>
  )
}
