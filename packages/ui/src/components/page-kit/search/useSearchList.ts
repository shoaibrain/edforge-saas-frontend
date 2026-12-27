/**
 * The combobox's keys over its options: ↓ and ↑ move the active row (and
 * wrap), Enter picks it so it opens in place. Escape belongs to the surface.
 * With `first`, the first row is active from the start, so Enter acts on the
 * top result without an arrow key.
 */
import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'

export interface SearchList {
  active: number
  setActive: (index: number) => void
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
}

/** The one row a listbox calls selected: the arrowed row, else the open one. */
export function selectedIndex(active: number, open: number): number {
  return active >= 0 ? active : open
}

export function useSearchList(count: number, onPick: (index: number) => void, resetKey?: unknown, { first = false }: { first?: boolean } = {}): SearchList {
  const start = first ? 0 : -1
  const [active, setActive] = useState(start)
  useEffect(() => setActive(start), [resetKey, count, start])
  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (count === 0) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActive((i) => (i + 1) % count)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((i) => (i <= 0 ? count - 1 : i - 1))
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault()
        onPick(active)
      }
    },
    [active, count, onPick],
  )
  // The list can shrink before the reset runs: never hand out a row that's gone.
  return { active: active < count ? active : -1, setActive, onKeyDown }
}
