/**
 * CL-6 keys on desktop: T for today, ← and → for previous and next, D, W, M
 * and Y for the views. Never while typing or with a modifier held.
 */
import { useEffect, useRef } from 'react'
import { VIEW_KEYS, type TimePeriod } from './time-model'

export interface TimeKeyHandlers {
  onToday: () => void
  onPrevious: () => void
  onNext: () => void
  onView: (view: TimePeriod) => void
  /** The views this role can open. A hidden view's letter does nothing (ruling 20:16, item 4). */
  views?: readonly TimePeriod[]
}

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || !!target.closest('[role="dialog"], [role="combobox"], [role="menu"], [role="textbox"], [contenteditable=""], [contenteditable="true"]')
}

/** Controls that move their own focus with the arrows keep them. */
const OWN_ARROWS = '[role="radiogroup"], [role="grid"], [role="tablist"], [role="listbox"], [role="slider"]'

const BY_KEY = new Map(Object.entries(VIEW_KEYS).map(([view, key]) => [key, view as TimePeriod]))

export function useTimeKeys(handlers: TimeKeyHandlers, enabled = true): void {
  const ref = useRef(handlers)
  ref.current = handlers
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return
      const h = ref.current
      const arrow = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
      if (arrow && e.target instanceof HTMLElement && e.target.closest(OWN_ARROWS)) return
      if (e.key === 'ArrowLeft') h.onPrevious()
      else if (e.key === 'ArrowRight') h.onNext()
      else {
        const key = e.key.length === 1 ? e.key.toUpperCase() : ''
        if (key === 'T') h.onToday()
        else if (BY_KEY.has(key) && (!h.views || h.views.includes(BY_KEY.get(key)!))) h.onView(BY_KEY.get(key)!)
        else return
      }
      e.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [enabled])
}
