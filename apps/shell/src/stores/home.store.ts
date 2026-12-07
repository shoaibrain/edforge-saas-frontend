/**
 * Home Dashboard Store
 *
 * Shared state for the home page that the Header reads: whether a V2 Home
 * (Today, or the student dashboard) is showing.
 */

import { create } from 'zustand'

interface HomeStore {
  /** Whether V2 home page is active (for Header conditional rendering) */
  isHomeV2Active: boolean

  setHomeV2Active: (active: boolean) => void
}

export const useHomeStore = create<HomeStore>()((set) => ({
  isHomeV2Active: false,

  setHomeV2Active: (active) => set({ isHomeV2Active: active }),
}))
