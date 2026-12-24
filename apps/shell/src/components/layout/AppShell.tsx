import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { setShellTaskBar } from '@edforge/config/phone-chrome'
import { useDockPlaceValue, useFramePageValue } from '@edforge/config/dock-place'
import { useRouter, useRouterState } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { OfflineBanner, TaskBar, useBreakpoint, useKeyboardOpen, useMediaQuery, useOnlineStatus, useShellScrollOwner } from '@edforge/ui'
import { Sidebar } from './Sidebar'
import { IconRail } from './IconRail'
import { TopBar } from './TopBar'
import { TaskTitleBar } from './TaskTitleBar'
import { Dock } from './Dock'
import { PageSchoolLines } from './PageSchoolLines'
import { SkipLink } from './SkipLink'
import { SchoolTransitionOverlay } from './SchoolTransitionOverlay'
import { SignOutGuard } from './SignOutGuard'
import { PhoneInstallBanner } from './PhoneInstallBanner'
import { GlobalSearch } from '../search/GlobalSearch'
import { endAppStart } from './AppStartLoader'
import { useAppStore } from '../../stores/app.store'
import { useSidebarCollapseStore } from '../../stores/sidebar-collapse.store'
import { WIDE_DESKTOP_PX, isSidebarShortcut, sidebarCollapsed } from '../../lib/sidebar-collapse'
import { useRouteFocus, useRouteAnnouncement } from '../../hooks/useFocusManagement'
import { useTouchWide } from '../../hooks/useTouchWide'
import { useTextEntryFocused } from '../../hooks/useTextEntryFocused'
import { usePhoneChrome } from '../../hooks/usePhoneChrome'
import { isTaskScreen } from '../../lib/phone-persona'
import { preloadAppModules, shouldPreloadOnIdle } from '../../lib/app-modules'
import { cn } from '../../lib/utils'

interface AppShellProps {
  children: ReactNode
}

const MAIN_STYLE: CSSProperties = {
  position: 'relative', // LOAD-BEARING: drawer absolute positioning
  transition: 'background 0.3s, box-shadow 0.3s',
  scrollbarWidth: 'thin',
  scrollbarColor: 'var(--shell-scroll-thumb) transparent',
}

/**
 * One navigation system per layout (#711 §5, D-16, FS-6): a phone, held
 * either way, and a tablet held in the hand get the floating glass dock; a tablet with a pointer the 68px
 * rail; a desktop the 240px sidebar (the rail when folded). Every layout has
 * the one top bar (FS-7). The content pane is always #main-content; where the
 * dock floats over it, the content scrolls underneath with room at its end so
 * the last row clears the dock.
 */
const DESKTOP_STYLE = { transition: 'background 0.3s' }

/**
 * The page's own heading, for a task screen that names itself no other way.
 * Read once the page has rendered and again whenever it changes (a lazy page
 * mounts after the shell), never from the task bar's own h1.
 */
export function usePageHeading(enabled: boolean): string {
  const [heading, setHeading] = useState('')
  useEffect(() => {
    const pane = document.getElementById('main-content')
    if (!enabled || !pane) return
    const read = () => {
      const h1 = [...pane.querySelectorAll('h1')].find((h) => !h.closest('[data-task-bar]'))
      setHeading(h1?.getAttribute('aria-label') || h1?.textContent?.trim() || '')
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(pane, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [enabled])
  return enabled ? heading : ''
}

/**
 * Whether the page on screen draws this part itself, so the shell leaves its own out (design 2.0.2: one head, one
 * offline line a page). Read once the page has rendered and again whenever it changes.
 */
function usePagePart(selector: string, enabled: boolean): boolean {
  const [found, setFound] = useState(false)
  useLayoutEffect(() => {
    const pane = document.getElementById('main-content')
    if (!enabled || !pane) return
    const read = () => setFound(!!pane.querySelector(selector))
    read()
    const observer = new MutationObserver(read)
    observer.observe(pane, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [selector, enabled])
  return enabled && found
}

/**
 * A task screen on a phone or a tablet in the hand (FS-8): Cancel, the task's
 * name and, on a phone without a save bar, the one filled button; no dock.
 * The page names the task through its frame; Cancel goes back by default.
 */
function ShellTaskBar({ variant, chrome, v2 }: { variant: 'phone' | 'tablet'; chrome: ReturnType<typeof usePhoneChrome>; v2: boolean }) {
  const router = useRouter()
  useLayoutEffect(() => {
    setShellTaskBar(true)
    return () => setShellTaskBar(false)
  }, [])
  const pageTitle = usePageHeading(!chrome?.task?.title && !chrome?.title)
  const title = chrome?.task?.title || chrome?.title || pageTitle
  const ownHead = usePagePart('[data-page-head]', v2)
  // A v2 task (the page said so through the dock place): the title alone; its foot carries Cancel. A page that draws
  // its own head (the task kit's PageHead on a phone or a tablet) is not named twice.
  if (v2) return <TaskTitleBar variant={variant} title={ownHead ? null : title} />
  const done = chrome?.task?.done
  return (
    <TaskBar
      variant={variant}
      title={title}
      onCancel={chrome?.task?.onCancel ?? (() => router.history.back())}
      done={done && { label: done.label, onPress: done.onPress, enabled: done.enabled }}
    />
  )
}

export function AppShell({ children }: AppShellProps) {
  const { t } = useTranslation('common')
  const layout = useBreakpoint()
  const isPhone = layout === 'phone'
  const touchWide = useTouchWide()
  const isSchoolTransitioning = useAppStore((s) => s.isSchoolTransitioning)
  const chrome = usePhoneChrome()
  // A task route is a task until its page says its last step is done (Admit's "admitted" view).
  const taskRoute = useRouterState({
    select: (s) => isTaskScreen(s.location.pathname, s.location.search as Record<string, unknown>),
  })
  // A v2 page says it is a task (DK-16), whatever its route.
  const v2Task = useDockPlaceValue()?.shape === 'task'
  const framePage = useFramePageValue()
  // A v2 page that says it is pushed, with its way back, is a pushed screen even on a task route: no task bar.
  const pushedPage = !!framePage && chrome?.chrome === 'pushed' && !!chrome.pageBack
  const onTaskScreen = (taskRoute || v2Task) && !chrome?.taskDone && !pushedPage
  const typing = useTextEntryFocused()
  const keyboardOpen = useKeyboardOpen()
  // A list's search field lives in the dock, so the dock stays up over its keyboard (DK-13).
  const [finding, setFinding] = useState(false)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const wideScreen = useMediaQuery(`(min-width: ${WIDE_DESKTOP_PX}px)`)
  const choice = useSidebarCollapseStore((s) => s.collapsed)
  const setCollapsed = useSidebarCollapseStore((s) => s.setCollapsed)
  const online = useOnlineStatus()
  // The kit's offline line, or a page's own banner marked as its offline notice.
  const ownOfflineLine = usePagePart('.offline-line, [data-page-offline]', !isPhone && !online)
  const desktop = layout === 'desktop' && !touchWide
  const collapsed = desktop && sidebarCollapsed(choice, pathname, wideScreen)
  const toggleSidebar = () => setCollapsed(!collapsed)

  // ⌘\ or Ctrl+\ folds and opens the desktop sidebar (Round 4 C-10). A modifier chord, so typing is never caught.
  useEffect(() => {
    if (!desktop) return
    const onKey = (e: KeyboardEvent) => {
      if (!isSidebarShortcut(e)) return
      e.preventDefault()
      setCollapsed(!collapsed)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [desktop, collapsed, setCollapsed])

  // The one scroll listener on #main-content (FS-5): the bar's edge, the title
  // moving into it, a stuck toolbar joining it, the dock's look and condensing.
  // Each new screen starts with the dock full.
  useShellScrollOwner(pathname)

  // Accessibility: Focus management on route changes
  useRouteFocus()
  useRouteAnnouncement()

  // On a fast, unmetered desktop link, fetch the module chunks once the shell
  // is idle so the first module visit does not wait on them. Phones and slow
  // links fetch a module when its tab is pressed instead (#711 §9).
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (!shouldPreloadOnIdle(isPhone, connection)) return
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1))
    idle(() => preloadAppModules())
  }, [isPhone])

  // The app is up: module and page loads from here on use the quiet loader.
  useEffect(endAppStart, [])

  // Task screens, a page that asks, and the soft keyboard hide the tabs (#717 §10.3, §10.5, plan §1.3).
  const showTabs = !onTaskScreen && !chrome?.hideTabBar && (finding || (!typing && !keyboardOpen))
  // A phone held either way has the dock and the phone's bar: one phone experience.
  const dockDevice = isPhone ? 'phone' : touchWide ? 'ipad' : null
  const showDock = dockDevice !== null && showTabs
  // The tablet with a pointer always has the rail; a desktop has it when the sidebar is folded.
  const rail = !touchWide && (layout === 'tablet' || collapsed)
  const wide = !isPhone && !touchWide
  // Where the main area starts, for a foot fixed to it (the task kit's commit bar on desktop).
  const mainLeft = !wide ? '0px' : rail ? 'var(--shell-sidebar-w-collapsed)' : 'var(--shell-sidebar-w)'
  useLayoutEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--shell-main-left', mainLeft)
    return () => {
      root.removeProperty('--shell-main-left')
    }
  }, [mainLeft])

  const main = (
    <main
      id="main-content"
      tabIndex={-1}
      aria-busy={isSchoolTransitioning || undefined}
      className={cn(
        // No fill of its own: the root draws the page ground once, as the design does.
        'h-full overflow-y-auto overflow-x-hidden overscroll-contain outline-none',
        isPhone && 'pl-[var(--safe-left)] pr-[var(--safe-right)]',
        // Room under the last row for the floating dock (#756 §4.1); a v2 page's margins carry it (kit .page).
        showDock && !framePage && (dockDevice === 'phone' ? 'pb-32' : 'pb-30'),
      )}
      style={MAIN_STYLE}
      aria-label="Main content"
    >
      {(isPhone || touchWide) && onTaskScreen ? (
        <ShellTaskBar variant={isPhone ? 'phone' : 'tablet'} chrome={chrome} v2={v2Task} />
      ) : (
        <>
          {isPhone && <TopBar kind="phone" chrome={chrome} />}
          {touchWide && <TopBar kind="ipad" chrome={chrome} />}
        </>
      )}
      {wide && <TopBar kind="wide" chrome={chrome} sidebar={desktop ? { collapsed, onToggle: toggleSidebar } : undefined} />}
      {framePage ? (
        <div
          data-frame-page={framePage.wide ? 'wide' : ''}
          className={cn(
            'mx-auto',
            !framePage.wide && 'max-w-[var(--content-max)]',
            isPhone ? cn('px-4', showDock ? 'pb-30' : 'pb-27.5') : touchWide ? 'px-6 pb-30' : 'px-8 pb-12',
          )}
        >
          {children}
        </div>
      ) : (
        children
      )}
      <SchoolTransitionOverlay />
      <SignOutGuard />
    </main>
  )

  // One tree for every layout, so crossing a breakpoint (a resize, a tablet
  // turning) keeps the page mounted and its form state (#752 LAY-11).
  return (
    <div
      className={isPhone || touchWide ? 'relative flex h-dvh flex-col overflow-hidden bg-[var(--shell-page-bg)]' : 'h-dvh overflow-hidden bg-[var(--shell-page-bg)]'}
      style={isPhone ? undefined : DESKTOP_STYLE}
    >
      <SkipLink targetId="main-content" />
      {wide && (rail ? <IconRail /> : <Sidebar />)}
      <div
        className={
          !wide
            ? 'min-h-0 flex-1'
            : `flex flex-col h-dvh ${rail ? 'ml-[var(--shell-sidebar-w-collapsed)]' : 'ml-[var(--shell-sidebar-w)]'}`
        }
      >
        {/* One offline notice for every tablet and desktop page (S13-09, audit X9): the page's own line when it draws one, else this one. Phone screens keep theirs. */}
        {!isPhone && !ownOfflineLine && <OfflineBanner message={t('hig.offlineWide')} className="mx-[var(--shell-cp-gap)] my-2 rounded-xl" />}
        <div className={!wide ? 'h-full' : 'flex-1 min-h-0'}>{main}</div>
      </div>
      {isPhone && !onTaskScreen && <PhoneInstallBanner dockVisible={showDock} />}
      {showDock && <Dock device={dockDevice} onFinding={setFinding} />}
      <PageSchoolLines />
      <GlobalSearch />
    </div>
  )
}
