/**
 * Helpers for rows that are real links (RowLink, #790 S6-05).
 */
import type { MouseEvent } from 'react'

/** A click the browser should handle itself: new tab, new window, download. */
export function isModifiedClick(event: MouseEvent<HTMLElement>): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
}

/**
 * This page's address with search keys set (or removed with undefined): the
 * href of a row that opens Quick look (`{ sel: id }`) or closes it.
 */
export function searchHref(patch: Readonly<Record<string, string | undefined>>): string {
  if (typeof window === 'undefined') return '?'
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === '') url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  }
  return url.pathname + url.search
}
