/** The one search's small shared pieces: the list it can start in, and its keyboard shortcut. */
export type RecordSource = 'student' | 'contact' | 'staff' | 'invoice'

/** ⌘K on a Mac, Ctrl+K elsewhere; "/" too when the person isn't typing. */
export function isSearchShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>, typing: boolean): boolean {
  if (e.altKey || e.shiftKey) return false
  if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) return true
  return e.key === '/' && !typing && !e.metaKey && !e.ctrlKey
}
