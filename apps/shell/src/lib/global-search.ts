/**
 * Global search (⌘K, the CommandBar card), the pure half: the pages, settings
 * and things to do a person can reach, how a query matches them, what a query
 * is understood as, and which list a page is. Records (students, staff,
 * invoices) come from the API in `components/search/useSearchRecords`.
 *
 * Pages come from the same sidebar config every screen draws, so search never
 * offers a place the person's sidebar hides: the caller filters them with
 * the sidebar's own ABAC rule (`useSecureNavItems`) before matching.
 */
import type { LucideIcon } from 'lucide-react'
import { CalendarCheck, CalendarPlus, ClipboardCheck, ClipboardPlus, FilePlus2, HandCoins, School, Upload, UserPlus } from 'lucide-react'
import type { NavItem, NavItemGroup, SidebarModule } from '../config/sidebar-modules'
import type { PhonePersona } from './phone-persona'
import { searchRecentKey } from '@edforge/config/user-storage'

/**
 * What a row is, named after the Ed-Fi entity it shows where there is one: Student, Contact (a parent), Staff,
 * Section (a class) and the Invoice extension; then the app's own things to do, pages and settings.
 */
type SearchKind = 'student' | 'contact' | 'staff' | 'section' | 'invoice' | 'action' | 'page' | 'setting'

/** The record lists search reads, one source each. Contact waits on a backend search endpoint (no guardian search today). */
export type RecordSource = 'student' | 'contact' | 'staff' | 'invoice'

export interface SearchHit {
  /** Unique across kinds: `page:/academics/students`, `student:<id>`. */
  key: string
  kind: SearchKind
  title: string
  /** One plain line under the title: the module, the grade and number, the amount. Codes come last. */
  detail?: string
  /** The line carries a warning (late, owed): said in words, coloured as well (C-1). */
  tone?: 'warning'
  href: string
  icon?: LucideIcon
  /** A student or staff member: the row shows their face (photo, or the app's avatar, or initials), not an icon. */
  person?: { picture?: string }
  /** The picked row opens up with one sentence and its next step as the one filled button, Open beside it. */
  say?: string
  next?: { label: string; href: string }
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
  { id: 'action-leave', label: 'Approve leave', labelKey: 'search.action.leave', icon: CalendarCheck, href: '/people/leave', permission: { action: 'manage', resource: 'staff' }, requiresActiveSchool: true },
  { id: 'action-attendance', label: 'Take attendance', labelKey: 'search.action.attendance', icon: ClipboardCheck, href: '/academics/classrooms', permission: { action: 'create', resource: 'attendance' }, requiresActiveSchool: true },
  { id: 'action-admit', label: 'Admit a student', labelKey: 'search.action.admit', icon: UserPlus, href: '/academics/students/new', permission: { action: 'create', resource: 'students' }, requiresActiveSchool: true },
  { id: 'action-import', label: 'Import students', labelKey: 'search.action.import', icon: Upload, href: '/academics/students/import', permission: { action: 'create', resource: 'students' }, requiresActiveSchool: true },
  { id: 'action-classroom', label: 'New classroom', labelKey: 'search.action.classroom', icon: School, href: '/academics/classrooms/create', permission: { action: 'create', resource: 'classes' }, requiresActiveSchool: true },
  { id: 'action-exam', label: 'Create an exam', labelKey: 'search.action.exam', icon: ClipboardPlus, href: '/academics/exams/new', permission: { action: 'create', resource: 'assessments' }, requiresActiveSchool: true },
  { id: 'action-payment', label: 'Take a payment', labelKey: 'search.action.payment', icon: HandCoins, href: '/finance/payments/record', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
  { id: 'action-invoices', label: 'Bill students', labelKey: 'search.action.invoices', icon: FilePlus2, href: '/finance/invoices/generate', permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
  { id: 'action-event', label: 'Add to the calendar', labelKey: 'search.action.event', icon: CalendarPlus, href: '/calendar', permission: { action: 'view', resource: 'calendar' } },
]

/** Each role's usual jobs, best first: the first three the person may do are the round buttons before typing. */
const USUAL_JOBS: Record<PhonePersona, readonly string[]> = {
  admin: ['action-admit', 'action-invoices', 'action-leave', 'action-payment', 'action-exam'],
  principal: ['action-leave', 'action-admit', 'action-attendance', 'action-exam'],
  vp: ['action-leave', 'action-attendance', 'action-admit', 'action-exam'],
  staff: ['action-attendance', 'action-leave', 'action-admit'],
  teacher: ['action-attendance', 'action-exam', 'action-event'],
  accountant: ['action-payment', 'action-invoices', 'action-admit'],
}

export function usualJobs<T extends { id: string }>(persona: PhonePersona | null, allowed: readonly T[]): T[] {
  if (!persona) return []
  const byId = new Map(allowed.map((a) => [a.id, a]))
  return USUAL_JOBS[persona].flatMap((id) => byId.get(id) ?? []).slice(0, 3)
}

/** The list a page shows, so search can start in it ("In invoices"); null on any other page. */
const LIST_PAGES: readonly [string, RecordSource][] = [
  ['/academics/students', 'student'],
  ['/people/staff', 'staff'],
  ['/finance/invoices', 'invoice'],
]
export function listSourceFor(pathname: string): RecordSource | null {
  const path = pathname.replace(/\/+$/, '')
  for (const [href, source] of LIST_PAGES) if (path === href) return source
  return null
}

/** A list's own page, filtered by what was typed ("Show all"). */
export function listHref(source: RecordSource, query: string): string | null {
  const page = LIST_PAGES.find(([, s]) => s === source)?.[0]
  return page ? `${page}?q=${encodeURIComponent(query)}` : null
}

/**
 * What a query is understood as (S-4), said by the group heading instead of an explanation line:
 * "pay aarav" (a payment from a student) and "inv 0412" (an invoice number). Anything else is a plain search.
 */
export type Understood = { kind: 'pay'; term: string } | { kind: 'invoice'; term: string } | { kind: 'plain'; term: string }

const PAY = /^(?:take\s+(?:a\s+)?payment(?:\s+from)?|pay|payment|भुक्तानी(?:\s+लिनुहोस्)?)\s+(.+)$/iu
const INVOICE = /^(?:inv(?:oice)?|बिल)[\s#:-]*(\d[\d-]*)$/iu

export function understand(query: string): Understood {
  const q = query.trim().replace(/\s+/g, ' ')
  const pay = PAY.exec(q)
  if (pay) return { kind: 'pay', term: pay[1].trim() }
  const inv = INVOICE.exec(q)
  if (inv) return { kind: 'invoice', term: inv[1] }
  return { kind: 'plain', term: q }
}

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

/** Recently opened: the last eight things opened on this device (CommandBar card). */
const RECENT_MAX = 8

/**
 * The last records the person opened from search at this school, newest first. Kept on this device only, under a
 * user-scoped key, so sign-out (or another person signing in) wipes it and one school never shows another's names.
 */
const RECORD_KINDS: ReadonlySet<SearchKind> = new Set(['student', 'contact', 'staff', 'section', 'invoice'])

export function readRecent(schoolId: string | null | undefined): SearchHit[] {
  if (!schoolId) return []
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(searchRecentKey(schoolId))
    const list = raw ? (JSON.parse(raw) as SearchHit[]) : []
    return Array.isArray(list) ? list.filter((h) => h && RECORD_KINDS.has(h.kind) && typeof h.href === 'string' && typeof h.title === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

export function rememberRecent(schoolId: string | null | undefined, hit: SearchHit): void {
  if (!schoolId || !RECORD_KINDS.has(hit.kind)) return
  try {
    const plain: SearchHit = { key: hit.key, kind: hit.kind, title: hit.title, detail: hit.detail, href: hit.href, person: hit.person }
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
