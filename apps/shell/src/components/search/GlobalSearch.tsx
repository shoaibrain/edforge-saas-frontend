/**
 * The shell's one search (⌘K, FS-17). `<GlobalSearch />` sits once in AppShell
 * and registers with the search channel (`@edforge/config/search-channel`), so
 * the chrome draws its entry points (the desktop bar's field, the dock's
 * circle, DK-13) and opens it with the channel's `openSearch()`; Today's
 * pull-down calls the same function. ⌘K / Ctrl+K, and "/" when nothing is
 * being typed, open it on every page.
 *
 * The panel itself (SearchPanel: the CommandBar and what feeds it) is its own
 * chunk, fetched once the shell is idle and mounted the first time search
 * opens, then kept so it can close with its own motion.
 */
import { lazy, Suspense, useEffect, useState } from 'react'
import { registerSearch } from '@edforge/config/search-channel'
import { useTextEntryFocused } from '../../hooks/useTextEntryFocused'
import { isSearchShortcut } from '../../lib/global-search'
import { showSearch, trackPresses, useSearchStore } from './search-store'

export { openSearch } from '@edforge/config/search-channel'

import { v2FrameOn } from '../../config/nav-v2'

// The v2 frame draws the approved search (SearchSurfaceV2); off, the v1 CommandBar.
const loadPanel = () => (v2FrameOn() ? import('./SearchSurfaceV2').then((m) => ({ SearchPanel: m.SearchSurfaceV2 })) : import('./SearchPanel'))
const SearchPanel = lazy(() => loadPanel().then((m) => ({ default: m.SearchPanel })))

/** Registers search with the channel, which shows the chrome's search controls; unregisters on unmount. */
function useSearchChannel() {
  useEffect(() => {
    const untrack = trackPresses()
    const unregister = registerSearch((query) => {
      if (!useSearchStore.getState().open) showSearch(query)
    })
    return () => {
      unregister()
      untrack()
    }
  }, [])
}

/** ⌘K and Ctrl+K open search on every page; "/" too when nothing is being typed and the page doesn't answer it itself (Calendar). */
function useGlobalSearchShortcut() {
  const typing = useTextEntryFocused()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isSearchShortcut(e, typing)) return
      e.preventDefault()
      if (!useSearchStore.getState().open) showSearch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [typing])
}

/** Fetch the panel when the shell has nothing else to do, so the first ⌘K on a slow line doesn't wait for it. */
function usePrefetchPanel() {
  useEffect(() => {
    const prefetch = () => void loadPanel().catch(() => undefined)
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(prefetch, { timeout: 5000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(prefetch, 2000)
    return () => window.clearTimeout(id)
  }, [])
}

export function GlobalSearch() {
  useSearchChannel()
  useGlobalSearchShortcut()
  usePrefetchPanel()
  const open = useSearchStore((s) => s.open)
  const [mounted, setMounted] = useState(open)
  useEffect(() => {
    if (open) setMounted(true)
  }, [open])
  if (!mounted && !open) return null
  return (
    <Suspense fallback={null}>
      <SearchPanel />
    </Suspense>
  )
}
