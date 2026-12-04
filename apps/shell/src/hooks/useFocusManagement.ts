/**
 * Focus Management Hook
 * 
 * Manages focus for accessibility on route changes and dynamic content updates.
 * Ensures keyboard and screen reader users have a consistent experience.
 * 
 * Features:
 * - Focus main content on route changes
 * - Announce route changes to screen readers
 * - Focus trap management for modals
 */

import { useEffect, useRef, useCallback } from 'react'
import { useLocation } from '@tanstack/react-router'
import { useSidebarModule } from './useSidebarModule'

// ============================================================================
// ROUTE FOCUS MANAGEMENT
// ============================================================================

/**
 * Hook to manage focus on route changes.
 * Focuses the main content area when navigating to a new page.
 */
export function useRouteFocus() {
  const location = useLocation()
  const previousPathRef = useRef(location.pathname)

  useEffect(() => {
    // Only focus on actual route changes, not initial mount
    if (previousPathRef.current !== location.pathname) {
      previousPathRef.current = location.pathname

      // Small delay to ensure DOM is updated
      requestAnimationFrame(() => {
        // Try to focus the main content
        const mainContent = document.getElementById('main-content')
        if (mainContent) {
          // Set tabindex if not already focusable
          if (!mainContent.hasAttribute('tabindex')) {
            mainContent.setAttribute('tabindex', '-1')
          }
          mainContent.focus({ preventScroll: true })
        }
      })
    }
  }, [location.pathname])
}

// ============================================================================
// SCREEN READER ANNOUNCEMENTS
// ============================================================================

/**
 * Create a live region for screen reader announcements
 */
function createLiveRegion(): HTMLDivElement {
  const existingRegion = document.getElementById('sr-announcer')
  if (existingRegion) {
    return existingRegion as HTMLDivElement
  }

  const region = document.createElement('div')
  region.id = 'sr-announcer'
  region.setAttribute('role', 'status')
  region.setAttribute('aria-live', 'polite')
  region.setAttribute('aria-atomic', 'true')
  region.className = 'sr-only'
  document.body.appendChild(region)
  return region
}

/**
 * Hook to announce messages to screen readers
 */
export function useScreenReaderAnnounce() {
  const announce = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    const region = createLiveRegion()
    region.setAttribute('aria-live', priority)
    
    // Clear and set message with delay for screen readers to pick up
    region.textContent = ''
    requestAnimationFrame(() => {
      region.textContent = message
    })

    // Clear after announcement
    setTimeout(() => {
      region.textContent = ''
    }, 1000)
  }, [])

  return announce
}

/**
 * Names the page on every route, the first load included (#752 A11Y-6).
 * The tab title is the section ("Finance · EdForge"): never the page's own
 * h1, which can be a student's name and would land in browser history. The
 * screen-reader announcement names the page by its h1, waiting up to 5 s for
 * one to render; the path is never read out, because it carries ids.
 */
export function useRouteAnnouncement() {
  const location = useLocation()
  const announce = useScreenReaderAnnounce()
  const section = useSidebarModule().config.title
  const previousPathRef = useRef<string | null>(null)

  useEffect(() => {
    document.title = section ? `${section} · EdForge` : 'EdForge'
  }, [section, location.pathname])

  useEffect(() => {
    const first = previousPathRef.current === null
    if (previousPathRef.current === location.pathname) return
    previousPathRef.current = location.pathname
    if (first) return
    let observer: MutationObserver | null = null
    let giveUp: ReturnType<typeof setTimeout> | undefined
    const say = (name: string | null) => {
      observer?.disconnect()
      clearTimeout(giveUp)
      announce(name ? `Navigated to ${name}` : 'Page changed')
    }
    // Let the old page's h1 go first, then take the new one as soon as it renders.
    const settle = setTimeout(() => {
      const name = pageHeading()
      if (name) return say(name)
      observer = new MutationObserver(() => {
        const next = pageHeading()
        if (next) say(next)
      })
      observer.observe(document.body, { childList: true, subtree: true, characterData: true })
      giveUp = setTimeout(() => say(null), 5000)
    }, 300)
    return () => {
      clearTimeout(settle)
      clearTimeout(giveUp)
      observer?.disconnect()
    }
  }, [location.pathname, announce])
}

function pageHeading(): string | null {
  const h1 = document.querySelector('#main-content h1') ?? document.querySelector('h1')
  const text = (h1?.getAttribute('aria-label') || h1?.textContent || '').replace(/\s+/g, ' ').trim()
  return text || null
}

// ============================================================================
// FOCUS TRAP
// ============================================================================

/**
 * Hook to trap focus within a container (for modals, dialogs, etc.)
 * 
 * @param isActive - Whether the focus trap is active
 * @returns Ref to attach to the container element
 */
export function useFocusTrap<T extends HTMLElement>(isActive: boolean) {
  const containerRef = useRef<T>(null)

  useEffect(() => {
    if (!isActive || !containerRef.current) return

    const container = containerRef.current
    const focusableElements = container.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
    
    if (focusableElements.length === 0) return

    const firstElement = focusableElements[0]
    const lastElement = focusableElements[focusableElements.length - 1]

    // Focus first element on activation
    firstElement.focus()

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return

      if (e.shiftKey) {
        // Shift + Tab: moving backwards
        if (document.activeElement === firstElement) {
          e.preventDefault()
          lastElement.focus()
        }
      } else {
        // Tab: moving forwards
        if (document.activeElement === lastElement) {
          e.preventDefault()
          firstElement.focus()
        }
      }
    }

    container.addEventListener('keydown', handleKeyDown)
    return () => container.removeEventListener('keydown', handleKeyDown)
  }, [isActive])

  return containerRef
}

// ============================================================================
// RETURN FOCUS
// ============================================================================

/**
 * Hook to return focus to a triggering element when a modal/dialog closes
 */
export function useReturnFocus(isOpen: boolean) {
  const triggerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (isOpen) {
      // Store the currently focused element when opening
      triggerRef.current = document.activeElement as HTMLElement
    } else if (triggerRef.current) {
      // Return focus when closing
      triggerRef.current.focus()
      triggerRef.current = null
    }
  }, [isOpen])
}

