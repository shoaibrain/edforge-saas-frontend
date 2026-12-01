/**
 * Today's moment card, shared with the header so the live attendance strip
 * shows only once the card has scrolled away (L-08): while the card is on
 * screen the strip would repeat it.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'

let hero: Element | null = null
const listeners = new Set<() => void>()

/** The ref for the moment card's wrapper. */
export function setTodayHero(el: Element | null) {
  if (el === hero) return
  hero = el
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** True when there is no moment card to repeat, or it has scrolled out of view. */
export function useTodayHeroAway(): boolean {
  const el = useSyncExternalStore(subscribe, () => hero, () => null)
  const [onScreen, setOnScreen] = useState(true)
  const canObserve = typeof IntersectionObserver !== 'undefined'
  useEffect(() => {
    if (!el || !canObserve) return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [el, canObserve])
  return !el || !canObserve || !onScreen
}
