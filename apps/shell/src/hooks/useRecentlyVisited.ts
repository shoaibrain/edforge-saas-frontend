/**
 * Recently Visited Pages Hook
 * 
 * Tracks and persists recently visited pages in localStorage,
 * enabling a Notion-style "Recently visited" carousel on the home page.
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// ============================================================================
// TYPES
// ============================================================================

export interface VisitedPage {
  path: string
  title: string
  icon: string // Icon name as string for serialization
  visitedAt: string // ISO date string
  module: string
}

interface RecentlyVisitedState {
  pages: VisitedPage[]
  addPage: (page: Omit<VisitedPage, 'visitedAt'>) => void
  clearPages: () => void
}

// ============================================================================
// ZUSTAND STORE
// ============================================================================

const MAX_RECENT_PAGES = 10

export const useRecentlyVisitedStore = create<RecentlyVisitedState>()(
  persist(
    (set) => ({
      pages: [],
      addPage: (page) =>
        set((state) => {
          // Remove existing entry for this path if it exists
          const filteredPages = state.pages.filter((p) => p.path !== page.path)

          // Add new entry at the beginning
          const newPage: VisitedPage = {
            ...page,
            visitedAt: new Date().toISOString(),
          }

          // Keep only the most recent pages
          const updatedPages = [newPage, ...filteredPages].slice(0, MAX_RECENT_PAGES)

          return { pages: updatedPages }
        }),
      clearPages: () => set({ pages: [] }),
    }),
    {
      name: 'edforge-recently-visited',
    }
  )
)
