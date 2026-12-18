/**
 * The phone dock's model (#756 spec §4.2): a pure function of the route, the
 * module and the persona. It never reads history, scroll position or usage,
 * so the same place always shows the same dock. The places themselves are
 * the persona's (lib/persona-places), the same config the tablet rail and the
 * desktop sidebar draw.
 *
 * Level 1 (`root`): the persona's places and the account circle.
 * Level 2 (`module`): inside Academics, Finance or People, for the admin and
 * principal: the lead circle (to Today; hold it for the module switcher) and
 * the module's four places.
 * Pushed (`pushed`): a record or setup screen, and the accountant's Invoices:
 * the lead circle goes back, and the screen's own action (published by
 * MobilePageFrame) fills the rest.
 * Hidden: task screens (`isTaskScreen`), the open keyboard, or a screen that
 * asks.
 */
import type { LucideIcon } from 'lucide-react'
import type { PlaceGlyphId } from '@edforge/ui'
import { isSchoolsHub } from '../components/schools/hub'
import {
  LEVEL_1,
  MODULE_PLACES,
  dockNavGroups,
  hasModuleLevel,
  moduleLead,
  moduleOfPath,
  placeOwning,
  type DockCounts,
  type DockModule,
  type PlaceDef,
} from './persona-places'
import { isTaskScreen, type PhonePersona } from './phone-persona'

export { dockNavGroups, type DockCounts, type DockModule }

export interface DockPlace {
  id: string
  labelKey: string
  href: string
  icon: LucideIcon
  /** EdForge's own glyph (DK-14); absent falls back to `icon`. */
  glyph?: PlaceGlyphId
  /** The badge to draw: 0 draws none. Never set on the active place. */
  badge: number
}

export type DockModel =
  | { level: 'hidden' }
  | { level: 'root'; places: DockPlace[]; activeId: string | null }
  | { level: 'module'; module: DockModule; places: DockPlace[]; activeId: string | null; switcher: DockPlace[] }
  | { level: 'pushed'; parent: string }
  /** Students and parents: their portal tabs, outside this model (P10). */
  | { level: 'portal' }

export interface DockEnv {
  /** The soft keyboard is up, or a text field has focus. */
  keyboardOpen?: boolean
  /** The screen asked for no dock (MobilePageFrame `hideTabBar`). */
  hideTabBar?: boolean
  /** Place ids that passed the sidebar's ABAC filter; undefined allows every place. */
  allowed?: ReadonlySet<string>
}

function normalise(pathname: string): string {
  const path = pathname.replace(/\/+$/, '')
  return path === '' ? '/home' : path
}

function owns(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`)
}

/**
 * Setup screens open pushed from the account sheet (§6.6), where the trip
 * leads back to it. Reached any other way, each goes back to the page that
 * owns it, the same place as the page's own back.
 */
const SETUP: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/settings$/, '/home'],
  [/^\/settings\//, '/settings'],
  [/^\/academics\/setup(\/|$)/, '/academics'],
  [/^\/finance\/configuration(\/|$)/, '/finance'],
  [/^\/people\/(access|roles)(\/|$)/, '/people'],
]

/** Pages beside the Students list, not a student's record. */
const STUDENT_LIST_SIBLINGS = new Set(['new', 'import', 'reports', 'enrollment', 'families'])
/** Pages beside the Exams list, not an exam. */
const EXAM_LIST_SIBLINGS = new Set(['new', 'plan'])

/** The parent a pushed screen goes back to when there is no history; null when the route is not pushed. */
export function pushedParent(pathname: string): string | null {
  const path = normalise(pathname)
  // A classroom's own screen (D7); `create` is a sibling of the list.
  const classroom = /^\/academics\/classrooms\/([^/]+)$/.exec(path)
  if (classroom && classroom[1] !== 'create') return '/academics/classrooms'
  // Academics records and pages opened from a list or the overview (AC-02): a student's record (its Call sits in the dock), an exam, Curriculum.
  const student = /^\/academics\/students\/([^/]+)$/.exec(path)
  if (student && !STUDENT_LIST_SIBLINGS.has(student[1]!)) return '/academics/students'
  const exam = /^\/academics\/exams\/([^/]+)$/.exec(path)
  if (exam && !EXAM_LIST_SIBLINGS.has(exam[1]!)) return '/academics/exams'
  if (path === '/academics/curriculum') return '/academics'
  // The calendar opens pushed from Today and the Academics overview (§6.7, D5).
  if (owns(path, '/calendar') || owns(path, '/academics/calendar')) return '/home'
  return SETUP.find(([re]) => re.test(path))?.[1] ?? null
}

/** Where a pushed screen goes back to for this persona; null when the route is one of its places or not pushed. */
export function pushedFor(pathname: string, persona: PhonePersona | null): string | null {
  const path = normalise(pathname)
  const parent = pushedParent(path)
  // Calendar is pushed from Today, except for a persona whose places include it (the teacher's, DK-14 board).
  const calendarPlace = !!persona && owns(path, '/calendar') && LEVEL_1[persona].some((d) => d.id === 'calendar')
  return parent && !calendarPlace ? parent : null
}

/** The words of a pushed screen's way back: the name of the place it returns to, when the parent is a place. */
export function placeAt(href: string, persona: PhonePersona | null): PlaceDef | null {
  const defs = [...(persona ? LEVEL_1[persona] : []), ...Object.values(MODULE_PLACES).flat()]
  return defs.find((d) => d.href === href) ?? null
}

function allowedBy(env: DockEnv) {
  return (def: PlaceDef) => !env.allowed || env.allowed.has(def.id)
}

/** The place whose route is the longest prefix of the path; null when none owns it. */
function activeOf(path: string, defs: PlaceDef[]): string | null {
  return placeOwning(path, defs)?.id ?? null
}

function toPlaces(defs: PlaceDef[], activeId: string | null, badgeOf: (def: PlaceDef) => number): DockPlace[] {
  return defs.map((d) => ({ id: d.id, labelKey: d.labelKey, href: d.href, icon: d.icon, glyph: d.glyph, badge: d.id === activeId ? 0 : Math.max(0, badgeOf(d)) }))
}

export function deriveDock(
  pathname: string,
  search: Record<string, unknown>,
  persona: PhonePersona | null,
  counts: DockCounts = {},
  env: DockEnv = {},
): DockModel {
  const path = normalise(pathname)
  if (isTaskScreen(path, search) || env.keyboardOpen || env.hideTabBar) return { level: 'hidden' }

  const parent = pushedFor(path, persona)
  // The calendar is pushed from Today, yet keeps the dock with Today lit; the bar carries "‹ Today" (kit cal.js, D5).
  const keepsDock = !!persona && parent === '/home' && owns(path, '/calendar')
  if (parent && !keepsDock) return { level: 'pushed', parent }
  if (!persona) return { level: 'portal' }

  const allowed = allowedBy(env)
  const module = hasModuleLevel(persona) ? moduleOfPath(path) : null
  if (module) {
    const defs = MODULE_PLACES[module].filter(allowed)
    if (defs.length > 0) {
      // Every route under the module belongs to one of its places; the rest are the Overview's (Curriculum, Calendar…).
      const activeId = activeOf(path, defs)
      const switcher = LEVEL_1[persona].filter(allowed)
      const needs = moduleLead(module, counts, env.allowed)
      const badgeOf = (d: PlaceDef) => (needs && d.id === needs.placeId ? needs.count : 0)
      return { level: 'module', module, places: toPlaces(defs, activeId, badgeOf), activeId, switcher: toPlaces(switcher, null, () => 0) }
    }
  }

  const defs = LEVEL_1[persona].filter(allowed)
  const activeId = activeOf(keepsDock ? parent : path, defs)
  // The Schools hub spans every school, and a module badge counts one school's work: none there (P-6, S12-05).
  const badgeOf = isSchoolsHub(path)
    ? () => 0
    : (d: PlaceDef) => (d.lead ? moduleLead(d.lead, counts, env.allowed)?.count ?? 0 : d.count ? counts[d.count] ?? 0 : 0)
  return { level: 'root', places: toPlaces(defs, activeId, badgeOf), activeId }
}
