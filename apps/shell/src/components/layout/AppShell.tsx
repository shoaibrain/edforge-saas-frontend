import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { OfflineBanner, useKeyboardOpen, useMediaQuery } from '@edforge/ui'
import { Sidebar } from './Sidebar'
import { IconRail } from './IconRail'
import { Header } from './Header'
import { PhoneCompactBar, PhoneHeader } from './PhoneHeader'
import { TabBar } from './TabBar'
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
import { useShellLayout } from '../../hooks/useShellLayout'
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
 * One navigation system per layout (#711 §5): phones get the floating dock
 * (portrait, #756 §4) or one top bar with inline tabs (landscape); tablets the
 * 68px rail; desktops the 240px sidebar. The content pane is always
 * #main-content. In portrait the dock floats over the content, which scrolls
 * underneath with 128px at its end so the last row clears the dock.
 */
const DESKTOP_STYLE = { transition: 'background 0.3s' }

export function AppShell({ children }: AppShellProps) {
  const { t } = useTranslation('common')
  const layout = useShellLayout()
  const isPhone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const isSchoolTransitioning = useAppStore((s) => s.isSchoolTransitioning)
  const onTaskScreen = useRouterState({
    select: (s) => isTaskScreen(s.location.pathname, s.location.search as Record<string, unknown>),
  })
  const typing = useTextEntryFocused()
  const keyboardOpen = useKeyboardOpen()
  const chrome = usePhoneChrome()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const wide = useMediaQuery(`(min-width: ${WIDE_DESKTOP_PX}px)`)
  const choice = useSidebarCollapseStore((s) => s.collapsed)
  const setCollapsed = useSidebarCollapseStore((s) => s.setCollapsed)
  const desktop = layout === 'desktop'
  const collapsed = desktop && sidebarCollapsed(choice, pathname, wide)
  const toggleSidebar = () => setCollapsed(!collapsed)

  // A new page opens at its top (Shell deep review: Settings kept the last page's scroll).
  // Back and Forward leave the pane alone, so the browser keeps the reader's place.
  const popped = useRef(false)
  useEffect(() => {
    const onPop = () => {
      popped.current = true
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  useEffect(() => {
    if (popped.current) {
      popped.current = false
      return
    }
    const pane = document.getElementById('main-content')
    if (pane) pane.scrollTop = 0
  }, [pathname])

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
  const showTabs = !onTaskScreen && !chrome?.hideTabBar && !typing && !keyboardOpen
  const showTabBar = layout === 'phone-portrait' && showTabs
  // Portrait has no fixed top bar (#752 UI-24): a root page's title scrolls
  // under the glass compact bar (#756 §5), the account circle sits in the
  // dock, and a pushed page draws its own bar, safe area included. In
  // landscape the header is also the tab bar, so it stays while tabs show.
  const landscape = layout === 'phone-landscape'
  const portrait = layout === 'phone-portrait'
  const pushed = chrome?.chrome === 'pushed'
  const showHeader = landscape && (!pushed || showTabs)

  const main = (
    <main
      id="main-content"
      tabIndex={-1}
      aria-busy={isSchoolTransitioning || undefined}
      className={cn(
        'h-full overflow-y-auto overflow-x-hidden overscroll-contain outline-none bg-[var(--shell-cp-bg)]',
        isPhone
          ? 'pl-[var(--safe-left)] pr-[var(--safe-right)]'
          : 'rounded-[var(--shell-cp-radius)] shadow-[var(--shell-cp-shadow)]',
        // Room under the last row for the floating dock (#756 §4.1); a page frame's grouped background runs on under it.
        showTabBar && 'pb-32',
        showTabBar && chrome && 'bg-[var(--shell-page-bg)]',
      )}
      style={MAIN_STYLE}
      aria-label="Main content"
    >
      {portrait && !pushed && <PhoneCompactBar chrome={chrome} />}
      {portrait && !pushed && <PhoneHeader landscape={false} showTabs={showTabs} chrome={chrome} />}
      {children}
      <SchoolTransitionOverlay />
      <SignOutGuard />
    </main>
  )

  // One tree for every layout, so crossing a breakpoint (a resize, a tablet
  // turning) keeps the page mounted and its form state (#752 LAY-11).
  // The tablet always has the rail; a desktop has it when the sidebar is folded.
  const rail = layout === 'tablet' || collapsed
  return (
    <div
      className={isPhone ? 'relative flex h-dvh flex-col overflow-hidden bg-[var(--shell-page-bg)]' : 'h-dvh overflow-hidden bg-[var(--shell-page-bg)]'}
      style={isPhone ? undefined : DESKTOP_STYLE}
    >
      <SkipLink targetId="main-content" />
      {isPhone ? (
        showHeader && <PhoneHeader landscape={landscape} showTabs={showTabs} chrome={chrome} />
      ) : (
        <>
          <Header rail={rail} sidebar={desktop ? { collapsed, onToggle: toggleSidebar } : undefined} />
          {rail ? <IconRail /> : <Sidebar />}
        </>
      )}
      <div
        className={
          isPhone
            ? 'min-h-0 flex-1'
            : `flex flex-col h-dvh pt-[var(--shell-topbar-h)] ${rail ? 'ml-[var(--shell-sidebar-w-collapsed)]' : 'ml-[var(--shell-sidebar-w)]'}`
        }
      >
        {/* One offline notice for every tablet and desktop page, in the shell (S13-09, audit X9); phone screens keep theirs. */}
        {!isPhone && <OfflineBanner message={t('hig.offlineWide')} className="mx-[var(--shell-cp-gap)] mb-2 rounded-xl" />}
        <div className={isPhone ? 'h-full' : 'flex-1 min-h-0 pt-0 px-[var(--shell-cp-gap)] pb-[var(--shell-cp-gap)]'}>{main}</div>
      </div>
      {isPhone && !onTaskScreen && <PhoneInstallBanner dockVisible={showTabBar} />}
      {showTabBar && <TabBar layout="bar" />}
      <GlobalSearch />
    </div>
  )
}
