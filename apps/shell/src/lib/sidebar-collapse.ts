/**
 * When the desktop sidebar folds to the icon rail (Round 4 C-10). Pure, so the
 * rule is unit-tested.
 *
 * The person's choice always wins. Until they choose, the pages that need the
 * width (the calendar and the wide tables) fold it on screens narrower than
 * 1280 px; every other page keeps it open.
 */

/** Pages that fold the sidebar by default below 1280 px. Exact paths: a record under them is not a wide table. */
export const AUTO_COLLAPSE_ROUTES: readonly string[] = [
  '/calendar',
  '/academics/students',
  '/finance/invoices',
  '/finance/payments',
  '/finance/accounts',
  '/people/staff',
]

export const WIDE_DESKTOP_PX = 1280

export function autoCollapses(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/'
  return AUTO_COLLAPSE_ROUTES.includes(path)
}

/** Whether the desktop shows the rail: the choice when there is one, else the page's default for this width. */
export function sidebarCollapsed(choice: boolean | null, pathname: string, wide: boolean): boolean {
  if (choice !== null) return choice
  return autoCollapses(pathname) && !wide
}

/** The toggle's shortcut: ⌘\ on Apple keyboards, Ctrl+\ elsewhere. */
export function isSidebarShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>): boolean {
  return e.key === '\\' && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey
}

export function shortcutLabel(platform: string): string {
  return /mac|iphone|ipad/i.test(platform) ? '⌘\\' : 'Ctrl+\\'
}
