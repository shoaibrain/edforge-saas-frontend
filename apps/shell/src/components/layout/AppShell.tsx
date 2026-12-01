import type { CSSProperties, ReactNode } from 'react'
import { useEffect } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useKeyboardOpen } from '@edforge/ui'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { PhoneHeader } from './PhoneHeader'
import { TabBar } from './TabBar'
import { SkipLink } from './SkipLink'
import { SchoolTransitionOverlay } from './SchoolTransitionOverlay'
import { endAppStart } from './AppStartLoader'
import { useAppStore } from '../../stores/app.store'
import { useRouteFocus, useRouteAnnouncement } from '../../hooks/useFocusManagement'
import { useShellLayout } from '../../hooks/useShellLayout'
import { useTextEntryFocused } from '../../hooks/useTextEntryFocused'
import { usePhoneChrome } from '../../hooks/usePhoneChrome'
import { isTaskScreen } from '../../lib/phone-persona'
import { preloadAppRemotes, shouldPreloadOnIdle } from '../../lib/mf-remotes'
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
 * One navigation system per layout (#711 §5): phones get the app bar + tab bar
 * (portrait) or one top bar with inline tabs (landscape); tablets the 68px
 * rail; desktops the 240px sidebar. The content pane is always #main-content.
 * `data-tab-bar` tells bottom bars in the content that the tab bar already
 * clears the home indicator.
 */
export function AppShell({ children }: AppShellProps) {
  const layout = useShellLayout()
  const isPhone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const isSchoolTransitioning = useAppStore((s) => s.isSchoolTransitioning)
  const onTaskScreen = useRouterState({
    select: (s) => isTaskScreen(s.location.pathname, s.location.search as Record<string, unknown>),
  })
  const typing = useTextEntryFocused()
  const keyboardOpen = useKeyboardOpen()
  const chrome = usePhoneChrome()

  // Accessibility: Focus management on route changes
  useRouteFocus()
  useRouteAnnouncement()

  // On a fast, unmetered desktop link, fetch the module remotes once the shell
  // is idle so the first module visit does not wait on remoteEntry.js. Phones
  // and slow links fetch a remote when its tab is pressed instead (#711 §9).
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (!shouldPreloadOnIdle(isPhone, connection)) return
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1))
    idle(() => preloadAppRemotes())
  }, [isPhone])

  // The app is up: module and page loads from here on use the quiet loader.
  useEffect(endAppStart, [])

  // Task screens, a page that asks, and the soft keyboard hide the tabs (#717 §10.3, §10.5, plan §1.3).
  const showTabs = !onTaskScreen && !chrome?.hideTabBar && !typing && !keyboardOpen
  const showTabBar = layout === 'phone-portrait' && showTabs
  // A pushed page draws its own bar. In landscape the header is also the tab bar, so it stays while tabs show.
  const landscape = layout === 'phone-landscape'
  const showHeader = chrome?.chrome !== 'pushed' || (landscape && showTabs)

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
      )}
      style={MAIN_STYLE}
      aria-label="Main content"
    >
      {children}
      <SchoolTransitionOverlay />
    </main>
  )

  if (isPhone) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-[var(--shell-page-bg)]" data-tab-bar={showTabBar ? 'visible' : undefined}>
        <SkipLink targetId="main-content" />
        {showHeader && <PhoneHeader landscape={landscape} showTabs={showTabs} chrome={chrome} />}
        <div className="min-h-0 flex-1">{main}</div>
        {showTabBar && <TabBar layout="bar" />}
      </div>
    )
  }

  const rail = layout === 'tablet'
  return (
    <div className="h-dvh overflow-hidden bg-[var(--shell-page-bg)]" style={{ transition: 'background 0.3s' }}>
      <SkipLink targetId="main-content" />
      <Header rail={rail} />
      <Sidebar rail={rail} />
      <div
        className={`flex flex-col h-dvh pt-[var(--shell-topbar-h)] ${rail ? 'ml-[var(--shell-sidebar-w-collapsed)]' : 'ml-[var(--shell-sidebar-w)]'}`}
      >
        {/* Body wrap — padding creates the inset gap */}
        <div className="flex-1 min-h-0 pt-0 px-[var(--shell-cp-gap)] pb-[var(--shell-cp-gap)]">{main}</div>
      </div>
    </div>
  )
}
