/**
 * The one search's open state and the place it starts from (CommandBar card, R-29).
 *
 * Anything may open it: the top bar's field, the dock's search circle, ⌘K, and
 * Today's pull-down (`openSearch()`). Whatever opened it gets focus back when it
 * closes. A page may put what it shows in `published` so search starts there:
 * "In invoices" on a list, "For Aarav Sharma" on a student.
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
}

export const useSearchStore = create<SearchState>(() => ({ open: false, opener: null, published: null }))

/**
 * Open search from anywhere: a button passes itself so focus returns to it; Today's pull-down passes nothing.
 * On a touch screen the keyboard comes up with it (see `primeKeyboard`).
 */
export function openSearch(opener?: HTMLElement | null): void {
  primeKeyboard()
  const from = opener ?? (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null)
  useSearchStore.setState({ open: true, opener: from && from !== document.body ? from : null })
}

export function closeSearch(): void {
  const { opener } = useSearchStore.getState()
  releaseKeyboardPrimer()
  useSearchStore.setState({ open: false, opener: null })
  if (opener?.isConnected) window.requestAnimationFrame(() => opener.focus({ preventScroll: true }))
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
  primer.tabIndex = -1
  primer.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none'
  document.body.appendChild(primer)
  primer.focus({ preventScroll: true })
}
export function releaseKeyboardPrimer(): void {
  primer?.remove()
  primer = null
}
