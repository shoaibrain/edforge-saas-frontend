import { useRouterState, type HistoryState } from '@tanstack/react-router'

/**
 * A student's name carried from one page to the next in history state, never
 * in the URL (#752 UI-07: names in URLs end up in logs, history and shared
 * links). The target page shows it until its own data names the student.
 */
export function carryName(name: string | undefined) {
  return (prev: HistoryState) => ({ ...prev, studentName: name }) as HistoryState
}

export function useCarriedName(): string | undefined {
  return useRouterState({
    select: (s) => {
      const value = (s.location.state as { studentName?: unknown }).studentName
      return typeof value === 'string' && value ? value : undefined
    },
  })
}
