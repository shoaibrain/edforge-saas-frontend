/**
 * Enrollment Store
 *
 * Zustand store for enrollment dashboard UI state.
 */

import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

// ============================================================================
// STATE
// ============================================================================

interface EnrollmentFiltersState {
  gradeLevel: string | null
  status: string | null
}

interface EnrollmentStoreState extends EnrollmentFiltersState {
  selectedYearId: string | null

  // Actions
  setSelectedYearId: (id: string | null) => void
  setGradeLevel: (level: string | null) => void
  setStatus: (status: string | null) => void
  resetFilters: () => void

  // Computed
  hasActiveFilters: () => boolean
  activeFilterCount: () => number
}

const defaultFilters: EnrollmentFiltersState = {
  gradeLevel: null,
  status: null,
}

// ============================================================================
// STORE
// ============================================================================

export const useEnrollmentStore = create<EnrollmentStoreState>((set, get) => ({
  ...defaultFilters,
  selectedYearId: null,

  setSelectedYearId: (id) => set({ selectedYearId: id }),
  setGradeLevel: (level) => set({ gradeLevel: level }),
  setStatus: (status) => set({ status }),
  resetFilters: () => set(defaultFilters),

  hasActiveFilters: () => {
    const state = get()
    return state.gradeLevel !== null || state.status !== null
  },

  activeFilterCount: () => {
    const state = get()
    let count = 0
    if (state.gradeLevel !== null) count++
    if (state.status !== null) count++
    return count
  },
}))

// ============================================================================
// SELECTOR HOOKS
// ============================================================================

export const useEnrollmentFilters = () =>
  useEnrollmentStore(
    useShallow((state) => ({
      gradeLevel: state.gradeLevel,
      status: state.status,
    }))
  )

export const useEnrollmentFilterActions = () =>
  useEnrollmentStore(
    useShallow((state) => ({
      setGradeLevel: state.setGradeLevel,
      setStatus: state.setStatus,
      resetFilters: state.resetFilters,
      hasActiveFilters: state.hasActiveFilters,
      activeFilterCount: state.activeFilterCount,
    }))
  )
