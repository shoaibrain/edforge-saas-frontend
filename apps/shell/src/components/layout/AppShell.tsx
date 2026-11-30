import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { SkipLink } from './SkipLink'
import { SchoolTransitionOverlay } from './SchoolTransitionOverlay'
import { endAppStart } from './AppStartLoader'
import { useAppStore } from '../../stores/app.store'
import { useRouteFocus, useRouteAnnouncement } from '../../hooks/useFocusManagement'
import { useFontStylesheets } from '../../lib/font-stylesheets'
import { preloadAppRemotes } from '../../lib/mf-remotes'

interface AppShellProps {
  children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const collapsed = useAppStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useAppStore((s) => s.toggleSidebar)
  const isSchoolTransitioning = useAppStore((s) => s.isSchoolTransitioning)

  // Accessibility: Focus management on route changes
  useRouteFocus()
  useRouteAnnouncement()
  useFontStylesheets('fraunces')

  // Fetch the module remotes once the signed-in shell is up, so the first
  // navigation to Academics / Finance / People does not wait on remoteEntry.js.
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1))
    idle(() => preloadAppRemotes())
  }, [])

  // The app is up: module and page loads from here on use the quiet loader.
  useEffect(endAppStart, [])

  // Keyboard shortcut: Cmd+B / Ctrl+B to toggle sidebar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleSidebar])

  return (
    <div
      className="h-dvh overflow-hidden bg-[var(--shell-page-bg)]"
      style={{ transition: 'background 0.3s' }}
    >
      {/* Skip link for keyboard/screen reader users */}
      <SkipLink targetId="main-content" />

      {/* Global Header — fixed full-width, z-45 above sidebar */}
      <Header />

      {/* Sidebar — fixed position, handles its own width */}
      <Sidebar />

      {/* Right column: content card (below fixed header) */}
      <div
        className={`flex flex-col h-dvh pt-[var(--shell-topbar-h)] ${collapsed ? 'ml-[var(--shell-sidebar-w-collapsed)]' : 'ml-[var(--shell-sidebar-w)]'}`}
        style={{ transition: 'margin-left var(--shell-transition)' }}
      >
        {/* Body wrap — padding creates the inset gap */}
        <div className="flex-1 min-h-0 pt-0 px-[var(--shell-cp-gap)] pb-[var(--shell-cp-gap)]">
          {/* Content card — the ONLY elevated surface */}
          <main
            id="main-content"
            tabIndex={-1}
            aria-busy={isSchoolTransitioning || undefined}
            className="h-full overflow-y-auto overflow-x-hidden overscroll-contain outline-none bg-[var(--shell-cp-bg)] rounded-[var(--shell-cp-radius)] shadow-[var(--shell-cp-shadow)]"
            style={{
              position: 'relative',  // LOAD-BEARING: drawer absolute positioning
              transition: 'background 0.3s, box-shadow 0.3s',
              scrollbarWidth: 'thin',
              scrollbarColor: 'var(--shell-scroll-thumb) transparent',
            }}
            aria-label="Main content"
          >
            {children}
            <SchoolTransitionOverlay />
          </main>
        </div>
      </div>
    </div>
  )
}
