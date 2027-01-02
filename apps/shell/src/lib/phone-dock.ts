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
import { isSettingsSetupPage, modulePlaces, rolePlaces, v2Lit, visitedModule, VISITOR_PLACES, type V2Place, type V2Role } from '../config/nav-v2'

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
  /** `goTo`: in the v2 frame, every place of the role, for holding Today (kit `openGo`, places/nav.json dock and more). */
  | { level: 'root'; places: DockPlace[]; activeId: string | null; goTo?: DockPlace[] }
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
  [/^\/people\/(access|roles)(\/|$)/, '/people/staff'],
]

/** The parent a pushed screen goes back to when there is no history; null when the route is not pushed. */
export function pushedParent(pathname: string): string | null {
  const path = normalise(pathname)
  // A classroom's own screen (D7); `create` is a sibling of the list.
  const classroom = /^\/academics\/classrooms\/([^/]+)$/.exec(path)
  if (classroom && classroom[1] !== 'create') return '/academics/classrooms'
  // Its saved roll (`?saved=1`) is pushed from the class; while being taken it is a task, which is read first.
  const roll = /^(\/academics\/classrooms\/[^/]+)\/attendance$/.exec(path)
  if (roll) return roll[1]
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

/** The same in the v2 frame, where the design draws no Back on the calendar: it is never pushed. */
export function pushedParentV2(pathname: string): string | null {
  const path = normalise(pathname)
  if (isSettingsSetupPage(path)) return '/settings'
  return owns(path, '/calendar') ? null : pushedParent(path)
}

/** A family opens a class from Today: the class list its address sits under is for staff (FamilyClassroomPage). */
export function familyParent(parent: string | null, family: boolean): string | null {
  return family && parent === '/academics/classrooms' ? '/home' : parent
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

/**
 * Whether the dock on this page draws a "can't sign in" badge at all. It is
 * only ever drawn on the People place or the Staff place, never on the active
 * place, so on the staff list (and wherever the dock is hidden or pushed) its
 * read would be thrown away and the dock leaves it to the cache.
 */
export function dockDrawsStaffCount(pathname: string, search: Record<string, unknown>, persona: PhonePersona | null, env: DockEnv = {}): boolean {
  const model = deriveDock(pathname, search, persona, { staffCantSignIn: 1 }, env)
  return (model.level === 'root' || model.level === 'module') && model.places.some((p) => p.badge > 0)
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

// ============================================================================
// THE V2 FRAME (v2Frame): every role's places from the design (config/nav-v2)
// ============================================================================

const NO_NEEDS: ReadonlyMap<string, number> = new Map()

/** A figure stays on its place while you are on it, as the design draws it (app/host.js `NEEDS`). */
function v2DockPlaces(places: V2Place[], needs: ReadonlyMap<string, number> = NO_NEEDS): DockPlace[] {
  return places.map((p) => ({ id: p.id, labelKey: p.labelKey, href: p.href, icon: p.icon, glyph: p.glyph, badge: needs.get(p.id) ?? 0 }))
}

/**
 * The v2 dock for a role: its own places (Calendar last, DK-15) with the one
 * you are on lit, or inside a module of its dock, Today and the module's
 * places (app/host.js `dock`). A page's own shape (a list's job, a record's
 * Back) is laid over it by the page; a task hides it. Setup and the old
 * record screens keep their pushed dock until their v2 pages land.
 */
export function deriveDockV2(pathname: string, search: Record<string, unknown>, role: V2Role, needs: ReadonlyMap<string, number> = NO_NEEDS, env: DockEnv = {}): DockModel {
  const path = normalise(pathname)
  if (isTaskScreen(path, search) || env.keyboardOpen || env.hideTabBar) return { level: 'hidden' }
  const parent = pushedParentV2(path)
  if (parent) return { level: 'pushed', parent }

  const allowed = (id: string) => !env.allowed || env.allowed.has(id)
  const own = rolePlaces(role)
  // Go to includes Calendar (DK-16), also for a role whose dock doesn't hold it.
  const everywhere = [...own.dock, ...own.more, ...own.last.filter((p) => p.id === 'calendar')]
  const lit = v2Lit(path, role)
  const visit = lit.place ? null : visitedModule(path, role)
  const module = lit.module ?? visit?.module
  if (module) {
    const places = modulePlaces(module, role)
      .dock.flatMap((p) => [p, ...(p.or ? [p.or] : [])].find((x) => allowed(`${module}:${x.id}`)) ?? [])
      .filter((p) => !visit || VISITOR_PLACES.has(p.id))
    const switcher = everywhere.filter((p) => allowed(p.id))
    // A module's places carry no badge in the design.
    if (!visit || places.length > 0) return { level: 'module', module, places: v2DockPlaces(places), activeId: visit?.place ?? lit.place, switcher: v2DockPlaces(switcher) }
  }
  const places = own.dock.filter((p) => allowed(p.id))
  const activeId = lit.place && places.some((p) => p.id === lit.place) ? lit.place : null
  const goTo = everywhere.filter((p) => allowed(p.id))
  return { level: 'root', places: v2DockPlaces(places, needs), activeId, goTo: v2DockPlaces(goTo) }
}

/**
 * Whether the v2 dock on this page draws the count on People: only at the top
 * level, as a module's places carry no badge. Elsewhere its read would be
 * thrown away, so the dock doesn't make it.
 */
export function dockDrawsPeopleCount(pathname: string, search: Record<string, unknown>, role: V2Role, env: DockEnv = {}): boolean {
  const model = deriveDockV2(pathname, search, role, new Map([['people', 1]]), env)
  return model.level === 'root' && model.places.some((p) => p.badge > 0)
}
