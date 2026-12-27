/**
 * The one search's open state and the place it starts from (CommandBar card, R-29).
 *
 * The chrome's search controls (the desktop bar's field, the dock's circle) and
 * Today's pull-down open it through the search channel
 * (`openSearch()` in `@edforge/config/search-channel`); ⌘K too. Whatever opened
 * it gets focus back when it closes. A page may put what it shows in `published`
 * so search starts there: "In invoices" on a list, "For Aarav Sharma" on a student.
 */
import { create } from 'zustand'
import type { LucideIcon } from 'lucide-react'
import type { RecordSource } from '../../lib/global-search'

/** One thing to do for the record a page shows ("Take a payment" for Aarav). */
interface SearchJob {
  id: string
  label: string
  href: string
  icon: LucideIcon
  /** One plain line under it ("Owes NPR 4,500"). */
  detail?: string
}

/** What a page tells search about itself. A list names its source; a record page names the person or thing open. */
type SearchContext =
  | { kind: 'list'; source: RecordSource }
  | { kind: 'record'; label: string; jobs?: SearchJob[] }

interface SearchState {
  open: boolean
  /** The control that opened search, given focus again when it closes. */
  opener: HTMLElement | null
  published: SearchContext | null
  /** What a list's "Search the whole school for …" opened with: the surface starts with it typed, over the whole school. */
  seed: string
}

export const useSearchStore = create<SearchState>(() => ({ open: false, opener: null, published: null, seed: '' }))

/**
 * Shows search; only the channel handler and the shortcut call this. The opener is what had focus, else the control
 * just pressed (Safari and iOS don't focus a pressed button); Today's pull-down leaves neither, so nothing gets focus back.
 * On a touch screen the keyboard comes up with it (see `primeKeyboard`).
 */
export function showSearch(seed = ''): void {
  const focused = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  const pressedNow = pressed && pressed.isConnected && Date.now() - pressedAt < PRESS_MS ? pressed : null
  primeKeyboard()
  useSearchStore.setState({ open: true, opener: focused ?? pressedNow, seed })
}

const PRESS_MS = 1000
let pressed: HTMLElement | null = null
let pressedAt = 0
const notePress = (e: Event) => {
  const control = e.target instanceof Element ? e.target.closest<HTMLElement>('button, a[href], [role="button"]') : null
  if (!control) return
  pressed = control
  pressedAt = Date.now()
}

/** Remembers the control a pointer last pressed, while search is registered. */
export function trackPresses(): () => void {
  document.addEventListener('pointerdown', notePress, true)
  return () => {
    document.removeEventListener('pointerdown', notePress, true)
    pressed = null
  }
}

export function closeSearch(): void {
  const { opener } = useSearchStore.getState()
  releaseKeyboardPrimer()
  useSearchStore.setState({ open: false, opener: null, seed: '' })
  if (!opener) return
  // Wait until the panel has gone: the Dialog hands focus back as it unmounts, to what had focus before it (on a touch
  // screen the keyboard primer, already removed). The dock hides while the field has the keyboard and comes back as
  // new elements, so the circle that opened search may be gone: then focus goes to the control drawn in its place.
  const twin = twinSelector(opener)
  const refocus = (tries: number) => {
    const target = opener.isConnected ? opener : twin ? document.querySelector<HTMLElement>(twin) : null
    if (target && !document.querySelector('[data-command-bar]')) target.focus({ preventScroll: true })
    else if (tries > 0) window.setTimeout(() => refocus(tries - 1), 50)
  }
  window.requestAnimationFrame(() => refocus(20))
}

/** `button[data-dock-search]` for the dock's circle: the control's tag and its data attributes. */
function twinSelector(el: HTMLElement): string | null {
  const data = Object.keys(el.dataset)
    .filter((k) => k !== 'headlessuiState')
    .map((k) => `[data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}]`)
  return data.length ? el.tagName.toLowerCase() + data.join('') : null
}

/**
 * iOS shows the keyboard only for a focus made inside the tap itself, and the search field doesn't exist yet at
 * that moment. So a touch opener focuses an invisible field first; moving focus to the real one keeps the keyboard.
 */
let primer: HTMLInputElement | null = null
function primeKeyboard(): void {
  if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches) return
  releaseKeyboardPrimer()
  primer = document.createElement('input')
  primer.setAttribute('aria-hidden', 'true')
  // Part of the search surface, so the iPad dock stays up while it holds focus (useTextEntryFocused).
  primer.setAttribute('data-search-surface', '')
  primer.tabIndex = -1
  primer.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none'
  document.body.appendChild(primer)
  primer.focus({ preventScroll: true })
}
export function releaseKeyboardPrimer(): void {
  primer?.remove()
  primer = null
}
