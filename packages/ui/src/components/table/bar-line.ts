import { useSyncExternalStore } from 'react'

/**
 * What a phone list shows, for the phone bar to carry once the list's line has scrolled away (kit `.pbar.pl-sub`):
 * "438 students", or "Late · 24 of 2,716" when narrowed. Pressing the bar's title opens the same Show sheet.
 */
export interface BarLine {
  text: string
  /** Narrowed by a preset or a filter: the line reads in the tint. */
  filtered: boolean
  /** What the Show button says to assistive tech. */
  say: string
  open: () => void
}

let current: BarLine | null = null
const subs = new Set<() => void>()

export function publishBarLine(line: BarLine | null): void {
  current = line
  subs.forEach((fn) => fn())
}

export function useBarLine(): BarLine | null {
  return useSyncExternalStore(
    (fn) => {
      subs.add(fn)
      return () => subs.delete(fn)
    },
    () => current,
    () => null,
  )
}
