/**
 * The desktop sidebar's collapse choice (Round 4 C-10). `null` until the person
 * chooses; then their choice wins on every page.
 *
 * Kept in its own localStorage key, not the shared `edforge-app` cookie: the
 * module stores rewrite that cookie with their own shape and would drop it.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface SidebarCollapseStore {
  collapsed: boolean | null
  setCollapsed: (collapsed: boolean) => void
}

export const SIDEBAR_STORAGE_KEY = 'edforge-sidebar'

export const useSidebarCollapseStore = create<SidebarCollapseStore>()(
  persist(
    (set) => ({
      collapsed: null,
      setCollapsed: (collapsed) => set({ collapsed }),
    }),
    { name: SIDEBAR_STORAGE_KEY, storage: createJSONStorage(() => localStorage), partialize: (s) => ({ collapsed: s.collapsed }) },
  ),
)
