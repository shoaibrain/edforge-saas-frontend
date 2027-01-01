/**
 * Closing Take attendance goes back to the classroom you opened it from. Opening the classroom again
 * on top left Take attendance behind it, so the classroom's own Back reopened it.
 *
 * The classroom notes where its page sits in the browser's history; a task opened straight from it
 * steps back to it. Opened from anywhere else, the task lets the classroom take its own place instead.
 */
import { useEffect } from 'react'

let noted: { sectionId: string; at: number } | null = null

/** The router numbers each history entry; one it did not write counts as the first. */
function here(): number {
  return (window.history.state as { __TSR_index?: number } | null)?.__TSR_index ?? 0
}

/** Gone back past the classroom, by any page's Back: what opens next takes its number. */
function forgetPassed() {
  if (noted && here() < noted.at) noted = null
}

/** Called by the classroom page; `open` while it shows the classroom itself, not a tab or a step. */
export function useClassEntry(sectionId: string, open: boolean): void {
  useEffect(() => {
    if (!open) return
    const at = here()
    noted = { sectionId, at }
    window.addEventListener('popstate', forgetPassed)
    // Replaced where it stood: it is not behind what shows now.
    return () => {
      if (here() <= at) noted = null
    }
  }, [sectionId, open])
}

/**
 * Leave a task for the classroom it was opened from. False when that classroom is not the page
 * before it: the caller then replaces the task with the classroom.
 */
export function backToClass(sectionId: string): boolean {
  if (noted?.sectionId !== sectionId || noted.at !== here() - 1) return false
  const { at } = noted
  // A day chosen from a sheet leaves a second entry with the task's own number, so one step can fall short.
  const landed = () => {
    if (here() > at) window.history.back()
    else window.removeEventListener('popstate', landed)
  }
  window.addEventListener('popstate', landed)
  window.history.back()
  return true
}
