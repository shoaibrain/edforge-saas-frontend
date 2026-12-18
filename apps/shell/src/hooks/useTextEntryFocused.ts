import { useSyncExternalStore } from 'react'

const NOT_TEXT = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'])

/** A field that brings up the soft keyboard. */
export function isTextEntry(el: Element | null): boolean {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled
  if (el instanceof HTMLInputElement) return !el.readOnly && !el.disabled && !NOT_TEXT.has(el.type)
  return el instanceof HTMLElement && el.isContentEditable === true
}

function subscribe(callback: () => void): () => void {
  // Moving from one field to the next blurs before it focuses: read after both, so nothing flickers.
  const later = () => window.setTimeout(callback, 0)
  document.addEventListener('focusin', callback)
  document.addEventListener('focusout', later)
  return () => {
    document.removeEventListener('focusin', callback)
    document.removeEventListener('focusout', later)
  }
}

/** The search surface's field (marked `data-search-surface`, FS-17) keeps the dock: search lives in it (DK-13). */
function hidesChrome(el: Element | null): boolean {
  return isTextEntry(el) && !el?.closest('[data-search-surface]')
}

/**
 * True while a text field outside the search surface has focus. With `interactive-widget=resizes-content`
 * Android shrinks the layout viewport for the keyboard, so `useKeyboardOpen`
 * cannot see it there; focus is the signal that works on every phone.
 */
export function useTextEntryFocused(): boolean {
  return useSyncExternalStore(subscribe, () => hidesChrome(document.activeElement), () => false)
}
