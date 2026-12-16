/**
 * Global search (⌘K), the pure half: the pages and actions a person can
 * reach, and how a query matches them. Records (students, staff, invoices)
 * come from the API in `components/search/useSearchRecords`.
 *
 * Pages come from the same sidebar config every screen draws, so search never
 * offers a place the person's sidebar hides: the caller filters them with
 * the sidebar's own ABAC rule (`useSecureNavItems`) before matching.
 */
import type { LucideIcon } from 'lucide-react'
import { CalendarPlus, ClipboardPlus, FilePlus2, HandCoins, School, Upload, UserPlus } from 'lucide-react'
import type { NavItem, NavItemGroup, SidebarModule } from '../config/sidebar-modules'
import { searchRecentKey } from '@edforge/config/user-storage'

export type SearchKind = 'page' | 'action' | 'student' | 'staff' | 'invoice' | 'recent'

export interface SearchHit {
  /** Unique across kinds: `page:/academics/students`, `student:<id>`. */
  key: string
  kind: SearchKind
  title: string
  /** One line under the title: the module, the grade and number, the amount. */
  detail?: string
  href: string
  icon?: LucideIcon
  /** A student or staff member: the row shows their face (photo, or the app's avatar, or initials), not an icon. */
  person?: { picture?: string }
}

/**
 * The modules whose sidebars list pages, in the order their pages are
 * offered: the school's modules for staff, the portal's for a student or a
 * parent. Never both: an admin's permissions also pass the portal's pages.
 */
export const STAFF_SEARCH_MODULES: readonly SidebarModule[] = ['home', 'academics', 'people', 'finance', 'calendar', 'settings']
export const PORTAL_SEARCH_MODULES: readonly SidebarModule[] = ['home-student', 'home-parent', 'settings']

/**
 * The actions search offers, each a page that starts a task. Gated like a nav
 * item, so the caller's ABAC filter drops what the person can't do.
 */
export const SEARCH_ACTIONS: readonly NavItem[] = [
  { id: 'action-admit', label: 'Admit a student', labelKey: 'search.action.admit', icon: UserPlus, href: '/academics/students/new', permission: { action: 'create', resource: 'students' }, requiresActiveSchool: true },
  { id: 'action-import', label: 'Import students', labelKey: 'search.action.import', icon: Upload, href: '/academics/students/import', permission: { action: 'create', resource: 'students' }, requiresActiveSchool: true },
  { id: 'action-classroom', label: 'New classroom', labelKey: 'search.action.classroom', icon: School, href: '/academics/classrooms/create', permission: { action: 'create', resource: 'classes' }, requiresActiveSchool: true },
  { id: 'action-exam', label: 'Create an exam', labelKey: 'search.action.exam', icon: ClipboardPlus, href: '/academics/exams/new', permission: { action: 'create', resource: 'assessments' }, requiresActiveSchool: true },
  { id: 'action-payment', label: 'Take a payment', labelKey: 'search.action.payment', icon: HandCoins, href: '/finance/payments/record', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
  { id: 'action-invoices', label: 'Bill students', labelKey: 'search.action.invoices', icon: FilePlus2, href: '/finance/invoices/generate', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
  { id: 'action-event', label: 'Add to the calendar', labelKey: 'search.action.event', icon: CalendarPlus, href: '/calendar', permission: { action: 'view', resource: 'calendar' } },
]

/** Every linked page in the given modules' sidebars, once each: the first module that lists a page owns it. */
export function collectPages(modules: readonly { id: SidebarModule; groups: NavItemGroup[] }[]): { item: NavItem; module: SidebarModule }[] {
  const seen = new Set<string>()
  const out: { item: NavItem; module: SidebarModule }[] = []
  for (const m of modules) {
    for (const g of m.groups) {
      for (const item of g.items) {
        if (!item.href || seen.has(item.href)) continue
        seen.add(item.href)
        out.push({ item, module: m.id })
      }
    }
  }
  return out
}

/** Lower case, no accents, so "ecole" finds "École" and "SHYAM" finds "Shyam". */
export function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * How well `query` matches `text`: 0 is no match. Every word of the query must
 * start a word of the text ("stu acc" finds "Student accounts"); a match at
 * the very start ranks first, then a whole-word match, then the rest.
 */
export function matchScore(query: string, text: string): number {
  const q = fold(query).trim()
  if (!q) return 0
  const hay = fold(text)
  const words = hay.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const parts = q.split(/\s+/)
  if (!parts.every((p) => words.some((w) => w.startsWith(p)))) return 0
  if (hay.startsWith(q)) return 3
  if (words.includes(parts[0])) return 2
  return 1
}

/** The hits whose title or detail match, best first; ties keep their order. */
export function rankHits(query: string, hits: readonly SearchHit[], limit: number): SearchHit[] {
  return hits
    .map((hit, i) => ({ hit, i, score: Math.max(matchScore(query, hit.title) * 2, matchScore(query, `${hit.title} ${hit.detail ?? ''}`)) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.hit)
}

const RECENT_MAX = 5

/**
 * The last records the person opened from search at this school, newest first. Kept on this device only, under a
 * user-scoped key, so sign-out (or another person signing in) wipes it and one school never shows another's names.
 */
export function readRecent(schoolId: string | null | undefined): SearchHit[] {
  if (!schoolId) return []
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(searchRecentKey(schoolId))
    const list = raw ? (JSON.parse(raw) as SearchHit[]) : []
    return Array.isArray(list) ? list.filter((h) => h && typeof h.href === 'string' && typeof h.title === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

export function rememberRecent(schoolId: string | null | undefined, hit: SearchHit): void {
  if (!schoolId || (hit.kind !== 'student' && hit.kind !== 'staff' && hit.kind !== 'invoice')) return
  try {
    const { icon: _icon, ...plain } = hit
    const next = [plain, ...readRecent(schoolId).filter((h) => h.key !== hit.key)].slice(0, RECENT_MAX)
    localStorage.setItem(searchRecentKey(schoolId), JSON.stringify(next))
  } catch {
    // Private mode or a full store: search still works, it just forgets.
  }
}

/** ⌘K on a Mac, Ctrl+K elsewhere; "/" too when the person isn't typing. */
export function isSearchShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>, typing: boolean): boolean {
  if (e.altKey || e.shiftKey) return false
  if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) return true
  return e.key === '/' && !typing && !e.metaKey && !e.ctrlKey
}
