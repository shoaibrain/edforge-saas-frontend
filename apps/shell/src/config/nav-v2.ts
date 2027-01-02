/**
 * The v2 frame's places (design places/nav.json, copied by
 * scripts/nav/places.mjs into nav-v2.json): every role's dock (at most three
 * places, then Calendar, DK-15) and more, every module's dock and more, and
 * which place owns a sub-page. The prototype app draws its docks and
 * sidebars from the same list (app/host.js), and so does this frame.
 *
 * A place opens something that works on uat: the new page when it has
 * landed, otherwise today's page for it (`ON_UAT`). A place with no page on
 * uat yet is not drawn: there is no dead button.
 */
import { assignedAt, assignedNow } from './place-assignments'
import type { LucideIcon } from 'lucide-react'
import { BedDouble, BookOpen, Bus, CalendarClock, CalendarDays, ClipboardCheck, Clock, Coins, CalendarX, CreditCard, DoorOpen, FileText, Files, GraduationCap, HeartPulse, Home, Inbox, Moon, LayoutGrid, MessageSquare, Presentation, Printer, Receipt, Route, Settings, Store, UserCheck, Users, UsersRound, Wallet } from 'lucide-react'
import type { PlaceGlyphId } from '@edforge/ui'
import { hasV2Page, isPlaceWired } from './nav-v2-pages'
import type { UserIdentity } from '@edforge/types'
import { switchIsOn } from '@edforge/api-client/features'
import { isSampleCapture } from '@edforge/abac'
import { useAuthStore } from '../stores/auth.store'
import type { NavItem, NavItemGroup } from './sidebar-modules'
import NAV from './nav-v2.json'

export type V2Role = keyof typeof NAV.personas
export type V2Module = keyof typeof NAV.modules

interface NavLeaf {
  place?: string
  module?: string
  opens?: string
  word?: string
  mark?: string
}
type NavEntry = NavLeaf & { choice?: NavLeaf[]; rule?: string }

const PERSONAS = NAV.personas as Record<V2Role, { dock: NavEntry[]; more: NavEntry[] }>
const MODULES = NAV.modules as Record<V2Module, { title: string; dock: NavEntry[]; more: NavEntry[] }>
const OWNERS = NAV.owners as Record<string, string>
const ROUTES = NAV.routes as Record<string, string>
/** Each place's views in the design's order; the first is the place's own route. */
const VIEWS = NAV.views as Record<string, readonly string[]>

/** The v2 frame is on (v2Frame: on by default, off only in a local build with PUBLIC_FEATURE_SWITCHES=-v2Frame). */
export function v2FrameOn(): boolean {
  return switchIsOn(undefined, 'v2Frame')
}

/** The design commit the copy was made from. */
export const NAV_DESIGN = NAV.design

/** The design role a signed-in person sees; null without a school, or for a role the design has no navigation for. */
export function v2Role(user: Pick<UserIdentity, 'globalRole' | 'assignments'> | null, schoolId: string | null): V2Role | null {
  if (!user) return null
  if (user.globalRole === 'TenantAdmin') return 'admin'
  const school = schoolId ? user.assignments[schoolId] : undefined
  // Bus crew get the driver's or the helper's places once their bus is read.
  if ((school as string) === 'TransportCrew') return assignedAt(schoolId).find((a) => a === 'driver' || a === 'helper') ?? null
  // A residence's warden, a bus's driver or helper: the school role is Staff, the design role the assignment.
  const held = school === 'Staff' ? assignedAt(schoolId)[0] : undefined
  if (held && ownDockIsDrawn(held)) return held
  switch (school) {
    case 'Principal':
      return 'principal'
    case 'VicePrincipal':
      return 'vice-principal'
    case 'Teacher':
      return 'teacher'
    case 'Staff':
      return 'staff'
    case 'Accountant':
      return 'accountant'
    case 'Nurse':
      return 'nurse'
    case 'Counselor':
      return 'counselor'
    case 'Parent':
      return 'parent'
    case 'Student':
      return 'student'
    default:
      return null
  }
}

/**
 * Where a design route opens on uat, where that differs from the route
 * itself: today's page until the new one lands. null: nothing on uat yet,
 * so the place is not drawn. The module lanes change a row here when their
 * page lands.
 */
export const ON_UAT: Readonly<Record<string, string | null>> = {
  '/finance/billing': '/finance/invoices/generate',
  '/fees': '/parent-portal/fees',
  '/finance/families/$familyId': null,
  '/messages': null,
  '/messages/send': null,
  '/messages/sent/$sendId': null,
  '/people/residence': null,
  '/people/residence/rooms': null,
  '/people/residence/night-attendance': null,
  '/people/residence/handover': null,
  '/people/residence/sick-bay': null,
  '/people/residence/incidents': null,
  '/people/transport': null,
  '/people/transport/buses': null,
  '/people/transport/drive': null,
  '/people/transport/trip': null,
  '/people/transport/routes/new': null,
  '/people/transport/routes/$routeId': null,
  '/people/documents': null,
  '/academics/library': null,
  '/academics/inquiries': null,
  '/academics/meeting-day': null,
  '/academics/print': null,
  '/academics/timetable': null,
  '/home/bus/$studentId': null,
  '/settings/leave-edforge': null,
}

/**
 * A role's own pages on uat: a family's Today is the family overview, and until
 * the family Calendar is built for real schools its Calendar opens the child's
 * attendance, as the live app does.
 */
const ROLE_ON_UAT: Partial<Record<V2Role, Readonly<Record<string, string | null>>>> = { parent: { today: '/parent-portal', calendar: '/parent-portal/attendance' } }

/** The school's setup pages the design draws under Settings, at the addresses they have on uat. */
const SETTINGS_ON_UAT: readonly string[] = ['/academics/setup/year', '/academics/setup/day', '/academics/setup/classes', '/academics/setup/rooms']

export function isSettingsSetupPage(pathname: string): boolean {
  return SETTINGS_ON_UAT.includes(pathname.replace(/\/+$/, ''))
}

/** Routes on uat that no design place names, and the place that owns them until their pages go. */
const OWNED_ON_UAT: Readonly<Record<string, string>> = {
  ...Object.fromEntries(SETTINGS_ON_UAT.map((route) => [route, 'settings'])),
  '/finance/invoices': 'accounts',
  '/finance/agreements': 'accounts',
  '/finance/credit-notes': 'accounts',
  '/parent-portal': 'today',
  '/student-portal': 'today',
  // All schools is the organization admin's Today across schools (SC-9).
  '/schools': 'today',
}

/** Pages on uat behind a switch: linked only for a caller who says the switch is on. */
const SWITCHED_ON_UAT: ReadonlySet<string> = new Set(['/home/bus/$studentId'])

/**
 * Pages built but still on trial: in the menu only on the builds bundler/uat-build.ts marks,
 * and there only for a school with the page's own switch on (META `requiresAcadFlag`).
 */
const TRIAL_ON_UAT: ReadonlySet<string> = new Set([
  '/people/residence',
  '/people/residence/rooms',
  '/people/residence/night-attendance',
  '/people/transport',
  '/people/transport/buses',
  '/people/transport/drive',
  '/people/transport/trip',
  '/people/transport/routes/new',
  '/people/transport/routes/$routeId',
])

/** A place's route on uat for a role, or null when it has no page there yet. `busPages`: acadBusPages is on for this school. */
export function routeOnUat(placeId: string, role: V2Role, busPages = false, onTrial = import.meta.env.PUBLIC_UAT_PAGES === 'on'): string | null {
  // A v2 page built for the role opens at the design's route (pages/v2/<place>), once the router shows it there.
  if (isPlaceWired(placeId) && hasV2Page(placeId, role)) return ROUTES[placeId] ?? null
  const own = ROLE_ON_UAT[role]
  if (own && placeId in own) return own[placeId]
  const route = ROUTES[placeId]
  if (!route) return null
  if (busPages && SWITCHED_ON_UAT.has(route)) return route
  if (onTrial && TRIAL_ON_UAT.has(route)) return route
  return route in ON_UAT ? ON_UAT[route] : route
}

/** Sign-in lands on /home: where a role's Today is another page on uat (a parent's family overview), that page, so Today is lit. */
export function todayRedirect(role: V2Role | null): string | null {
  const today = role ? routeOnUat('today', role) : null
  return today && today !== '/home' ? today : null
}

/**
 * A design link (`place`, `place/view`, either with `#anchor`, as Today's
 * buttons name them in the design's places/links.json) as a URL on uat, or
 * null when nothing on uat opens it yet. The place's first view is its route;
 * any other view rides as `?view=<id>`, which only a v2 page reads, so it
 * resolves only where the role's v2 page is shown at that route. The anchor
 * rides along as the hash. A route's `$params` come from `params`.
 */
export function placeHref(target: string, role: V2Role, params: Readonly<Record<string, string>> = {}, busPages = false): string | null {
  const [path, anchor] = target.split('#')
  const [placeId, view] = path.split('/')
  const views = VIEWS[placeId]
  if (view && !views?.includes(view)) return null
  const other = !!view && view !== views[0]
  if (other && !(isPlaceWired(placeId) && hasV2Page(placeId, role))) return null
  const route = routeOnUat(placeId, role, busPages)
  if (!route) return null
  const href = route.replace(/\$([A-Za-z]+)/g, (whole, name: string) => (params[name] !== undefined ? encodeURIComponent(params[name]) : whole))
  if (href.includes('$')) return null
  return `${href}${other ? `?view=${encodeURIComponent(view)}` : ''}${anchor ? `#${anchor}` : ''}`
}

const STUDENTS_VIEW = { action: 'view', resource: 'students' } as const
const STAFF_VIEW = { action: 'view', resource: 'staff' } as const
const BILLING_VIEW = { action: 'view', resource: 'billing' } as const

interface PlaceMeta {
  /** i18n key under `nav:phoneTabs`; its English is the design's word. */
  labelKey: string
  icon: LucideIcon
  permission?: NavItem['permission']
  requiresActiveSchool?: boolean
  requiresSchoolFeature?: NavItem['requiresSchoolFeature']
  requiresAcadFlag?: NavItem['requiresAcadFlag']
  requiresAnySwitch?: NavItem['requiresAnySwitch']
}

/** What the frame needs to draw each place that has a page on uat. */
const META: Readonly<Record<string, PlaceMeta>> = {
  today: { labelKey: 'today', icon: Home },
  academics: { labelKey: 'academics', icon: GraduationCap, permission: STUDENTS_VIEW },
  people: { labelKey: 'people', icon: UsersRound, permission: STAFF_VIEW },
  finance: { labelKey: 'finance', icon: Wallet, permission: BILLING_VIEW },
  calendar: { labelKey: 'calendar', icon: CalendarDays, permission: { action: 'view', resource: 'calendar' } },
  // Settings opens Your profile, which every role has (pages/SettingsPage), so it asks for no permission.
  settings: { labelKey: 'settings', icon: Settings },
  messages: { labelKey: 'messages', icon: MessageSquare, requiresActiveSchool: true, requiresAnySwitch: ['acadConversations', 'acadSystemMessages'] },
  'academics-overview': { labelKey: 'overview', icon: LayoutGrid, permission: STUDENTS_VIEW },
  students: { labelKey: 'students', icon: GraduationCap, permission: STUDENTS_VIEW, requiresActiveSchool: true },
  classes: { labelKey: 'classes', icon: Presentation, permission: { action: 'view', resource: 'classes' }, requiresActiveSchool: true },
  exams: { labelKey: 'exams', icon: ClipboardCheck, permission: { action: 'view', resource: 'assessments' }, requiresActiveSchool: true },
  curriculum: { labelKey: 'curriculum', icon: BookOpen, permission: { action: 'view', resource: 'courses' }, requiresActiveSchool: true },
  staff: { labelKey: 'staff', icon: UserCheck, permission: STAFF_VIEW, requiresActiveSchool: true },
  leave: { labelKey: 'leave', icon: CalendarX, permission: STAFF_VIEW, requiresActiveSchool: true },
  'staff-attendance': { labelKey: 'attendance', icon: Clock, permission: STAFF_VIEW, requiresActiveSchool: true, requiresSchoolFeature: 'staffAttendance' },
  'finance-overview': { labelKey: 'overview', icon: LayoutGrid, permission: BILLING_VIEW },
  counter: { labelKey: 'counter', icon: Store, permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
  payments: { labelKey: 'payments', icon: Receipt, permission: BILLING_VIEW, requiresActiveSchool: true },
  accounts: { labelKey: 'accounts', icon: Coins, permission: BILLING_VIEW, requiresActiveSchool: true },
  'bill-students': { labelKey: 'billStudents', icon: FileText, permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
  'fee-setup': { labelKey: 'feeSetup', icon: CreditCard, permission: { action: 'manage', resource: 'billing' }, requiresActiveSchool: true },
  'family-fees': { labelKey: 'fees', icon: Wallet, permission: { action: 'view', resource: 'parent-portal:fees' } },
  // The Collections report asks for billing.
  collections: { labelKey: 'collections', icon: LayoutGrid, permission: BILLING_VIEW },
  // No page on uat yet (ON_UAT null): drawn only for the capture build's sample school, so none asks for a permission.
  'sick-bay': { labelKey: 'healthRoom', icon: HeartPulse },
  care: { labelKey: 'care', icon: BedDouble, requiresActiveSchool: true, requiresAcadFlag: 'acadResidential' },
  rooms: { labelKey: 'rooms', icon: DoorOpen, requiresActiveSchool: true, requiresAcadFlag: 'acadResidential' },
  'night-attendance': { labelKey: 'night', icon: Moon, requiresActiveSchool: true, requiresAcadFlag: 'acadResidential' },
  'drive-mode': { labelKey: 'drive', icon: Bus, requiresAcadFlag: 'acadBusPages' },
  'helper-trip': { labelKey: 'trip', icon: Route, requiresAcadFlag: 'acadBusPages' },
  timetable: { labelKey: 'timetable', icon: CalendarClock },
  inquiries: { labelKey: 'inquiries', icon: Inbox },
  'meeting-day': { labelKey: 'meetingDay', icon: Users },
  print: { labelKey: 'print', icon: Printer },
  'trips-today': { labelKey: 'trips', icon: Route, requiresActiveSchool: true, requiresAcadFlag: 'acadBusPages' },
  buses: { labelKey: 'buses', icon: Bus, requiresActiveSchool: true, requiresAcadFlag: 'acadBusPages' },
  'school-documents': { labelKey: 'documents', icon: Files },
}

export interface V2Place {
  /** A choice's next option: drawn when this one's school switch is off. */
  or?: V2Place
  /** The design's place id, or the module's id for a module's place in a role's dock. */
  id: string
  /** i18n key under `nav:phoneTabs`. */
  labelKey: string
  href: string
  icon: LucideIcon
  glyph?: PlaceGlyphId
  /** The module this place opens (a leader's People, Finance, Academics). */
  module?: V2Module
  permission?: NavItem['permission']
  requiresActiveSchool?: boolean
  requiresSchoolFeature?: NavItem['requiresSchoolFeature']
  requiresAcadFlag?: NavItem['requiresAcadFlag']
  requiresAnySwitch?: NavItem['requiresAnySwitch']
}

const GLYPHS = new Set<string>([
  'today', 'academics', 'people', 'finance', 'classes', 'students', 'calendar', 'payments', 'invoices', 'accounts', 'visits', 'messages',
  'overview', 'staff', 'leave', 'attendance', 'exams', 'settings', 'fees', 'n-counter', 'n-care', 'n-rooms', 'n-night', 'n-trips', 'n-drive',
])

/** The capture build's sample school draws every approved place, as the design does; a real build never does. */
const drawsEveryPlace = () => isSampleCapture(() => useAuthStore.getState().user?.tenantId)

/**
 * One nav entry as a place drawn on uat, or null when its page isn't there (a
 * choice takes its first that is). With `every`, a place with no page yet is
 * drawn at its design route.
 */
function placeOf(entry: NavEntry, role: V2Role, every: boolean): V2Place | null {
  if (entry.choice) {
    const [first, next] = entry.choice.flatMap((option) => placeOf(option, role, every) ?? [])
    return first ? { ...first, ...(next && { or: next }) } : null
  }
  const module = entry.module as V2Module | undefined
  const target = module ? entry.opens : entry.place
  const id = module ?? entry.place
  if (!target || !id) return null
  const href = routeOnUat(target, role) ?? (every ? ROUTES[target] : undefined)
  const meta = META[id]
  if (!href || !meta) return null
  return {
    id,
    labelKey: meta.labelKey,
    href,
    icon: meta.icon,
    glyph: entry.mark && GLYPHS.has(entry.mark) ? (entry.mark as PlaceGlyphId) : undefined,
    module,
    permission: meta.permission,
    requiresActiveSchool: meta.requiresActiveSchool,
    requiresSchoolFeature: meta.requiresSchoolFeature,
    requiresAcadFlag: meta.requiresAcadFlag,
    // The capture build's sample school draws every approved place.
    requiresAnySwitch: drawsEveryPlace() ? undefined : meta.requiresAnySwitch,
  }
}

const drawn = (entries: NavEntry[], role: V2Role, every: boolean) => entries.map((e) => placeOf(e, role, every)).filter((p): p is V2Place => p !== null)

/** Kept last in a sidebar, under the rule (app/host.js `LAST`). */
const LAST = new Set(['calendar', 'messages', 'settings'])

export interface V2RolePlaces {
  /** The dock, as the design lists it (app/host.js): at most four places, Calendar last where it is one. */
  dock: V2Place[]
  /** Under the dock's places in the sidebar, in press and hold, in search. */
  more: V2Place[]
  /** The sidebar's places under the rule: Messages and Settings. */
  last: V2Place[]
}

const ROLE_PLACES = new Map<string, V2RolePlaces>()

/**
 * The nav a role draws: its own, and after it the places of whatever else the
 * person is assigned to, so a teacher who is also a warden keeps both sets.
 */
/** Until every page of a role's dock is drawn, its holder keeps the staff places and gets the drawn ones after them. */
function ownDockIsDrawn(role: V2Role): boolean {
  const every = drawsEveryPlace()
  return PERSONAS[role].dock.every((entry) => placeOf(entry, role, every))
}

function navOf(role: V2Role): { dock: NavEntry[]; more: NavEntry[] } {
  const own = PERSONAS[role]
  const has = new Set([...own.dock, ...own.more].map((e) => e.place ?? e.module))
  const more = assignedNow()
    .filter((held) => held !== role)
    .flatMap((held) => [...PERSONAS[held].dock, ...PERSONAS[held].more])
    .filter((e) => {
      const id = e.place ?? e.module
      if (!id || has.has(id)) return false
      has.add(id)
      return true
    })
  return more.length ? { dock: own.dock, more: [...own.more, ...more] } : own
}

export function rolePlaces(role: V2Role): V2RolePlaces {
  const every = drawsEveryPlace()
  const key = `${role}|${every}|${assignedNow().join()}`
  let places = ROLE_PLACES.get(key)
  if (!places) {
    const nav = navOf(role)
    const dock = drawn(nav.dock, role, every)
    const more = drawn(nav.more, role, every)
    places = { dock, more: more.filter((p) => !LAST.has(p.id)), last: more.filter((p) => LAST.has(p.id)) }
    ROLE_PLACES.set(key, places)
  }
  return places
}

const MODULE_PLACES = new Map<string, { dock: V2Place[]; more: V2Place[] }>()

/** A module's places, as a role inside it sees them: its dock, and its more (sidebar, press and hold). */
export function modulePlaces(module: V2Module, role: V2Role): { dock: V2Place[]; more: V2Place[] } {
  const every = drawsEveryPlace()
  const key = `${module}|${role}|${every}`
  let places = MODULE_PLACES.get(key)
  if (!places) {
    const m = MODULES[module]
    const dock = drawn(m.dock, role, every)
    places = { dock, more: drawn(m.more, role, every).filter((p) => !dock.some((d) => d.id === p.id)) }
    MODULE_PLACES.set(key, places)
  }
  return places
}

/** `/academics/students/$studentId` as a test: the route, or a page under it. */
function matcher(route: string): (path: string) => number {
  const parts = route.split('/').filter(Boolean)
  return (path) => {
    const segs = path.split('/').filter(Boolean)
    if (segs.length < parts.length) return 0
    for (let i = 0; i < parts.length; i++) if (!parts[i].startsWith('$') && parts[i] !== segs[i]) return 0
    // Longer routes win; a fixed segment beats a parameter at the same length.
    return parts.length * 2 + parts.filter((p) => !p.startsWith('$')).length / 100
  }
}

/** The design place whose page the path is on uat: the most specific route it sits under. */
export function placeAtPath(pathname: string, role: V2Role): string | null {
  const path = pathname.replace(/\/+$/, '') || '/home'
  let best: string | null = null
  let score = 0
  const consider = (id: string, route: string | null) => {
    if (!route) return
    const s = matcher(route)(path)
    if (s > score) {
      best = id
      score = s
    }
  }
  // Where every place is drawn, a page not on uat yet is lit at its design route.
  const every = drawsEveryPlace()
  for (const id of Object.keys(ROUTES)) consider(id, routeOnUat(id, role) ?? (every ? ROUTES[id] : null))
  for (const [route, id] of Object.entries(OWNED_ON_UAT)) consider(id, route)
  return best
}

export interface V2Lit {
  /** The module whose dock is drawn; absent for the role's own dock. */
  module?: V2Module
  /** The lit place: a place of the role's own, or of the module; null lights none. */
  place: string | null
}

/**
 * Which dock a path draws, and which of its places is lit (app/host.js
 * `litFor`): the place itself, or its owner, or its owner's owner, when the
 * role has it as a place of its own; otherwise the module of the role's dock
 * that holds it; otherwise the role's own dock with nothing lit.
 */
export function v2Lit(pathname: string, role: V2Role): V2Lit {
  const at = placeAtPath(pathname, role)
  if (!at) return { place: null }
  const nav = navOf(role)
  const own = (id: string) => [...nav.dock, ...nav.more].some((e) => (e.choice ?? [e]).some((x) => !x.module && x.place === id))
  for (const id of [at, OWNERS[at], OWNERS[OWNERS[at]]]) {
    if (!id) continue
    if (own(id)) return { place: id }
    for (const entry of nav.dock) {
      const module = entry.module as V2Module | undefined
      if (!module) continue
      const m = MODULES[module]
      if ([...m.dock, ...m.more].some((e) => (e.choice ?? [e]).some((x) => x.place === id))) return { module, place: id }
    }
  }
  return { place: null }
}

export interface V2Side {
  /** Above the rule: the role's dock places, then its more. */
  above: string[]
  /** Under the rule: Messages and Settings (app/host.js `LAST`). */
  below: string[]
  /** The module that opens in place, when the lit page is one of a module in the role's dock. */
  module?: V2Module
  /** The open module's pages, as v2NavGroups names them (`<module>:<place>`). */
  pages: string[]
  /** The lit entry: a place of the role's own, or a page of the open module; null lights none. */
  lit: string | null
  /** By page, the one drawn when the school's switches hold that page off. */
  or: Record<string, string>
}

/** What People shows someone whose dock it isn't in: never the school's register, nor a residence or bus page. */
export const VISITOR_PLACES: ReadonlySet<string> = new Set(['staff', 'leave'])

/**
 * A staff member on a People page their dock doesn't hold (a teacher on Staff): People's places show there too.
 * Not on Leave, where the design keeps their own places with none lit.
 */
export function visitedModule(pathname: string, role: V2Role): { module: V2Module; place: string } | null {
  const at = placeAtPath(pathname, role)
  if (!at || role === 'parent' || role === 'student' || v2Lit(pathname, role).place) return null
  const place = [at, OWNERS[at], OWNERS[OWNERS[at]]].find((id) => id && VISITOR_PLACES.has(id))
  return place && place !== 'leave' ? { module: 'people', place } : null
}

/**
 * What the desktop sidebar draws for a path (app/host.js `sidebar`): the role's dock and more above the
 * rule, Messages and Settings under it, and the module whose page you are on open in place with its pages.
 */
export function v2Side(pathname: string, role: V2Role): V2Side {
  const own = rolePlaces(role)
  const { module, place } = v2Lit(pathname, role)
  const m = module ? modulePlaces(module, role) : null
  return {
    above: [...own.dock, ...own.more].map((p) => p.id),
    below: own.last.map((p) => p.id),
    module,
    pages: m ? [...m.dock, ...m.more].map((p) => `${module}:${p.id}`) : [],
    or: Object.fromEntries((m ? [...m.dock, ...m.more] : []).flatMap((p) => (p.or ? [[`${module}:${p.id}`, `${module}:${p.or.id}`]] : []))),
    lit: module && place ? `${module}:${place}` : place,
  }
}

function toNavItem(place: V2Place): NavItem {
  return {
    id: place.id,
    label: place.labelKey,
    labelKey: `phoneTabs.${place.labelKey}`,
    href: place.href,
    icon: place.icon,
    glyph: place.glyph,
    permission: place.permission,
    requiresActiveSchool: place.requiresActiveSchool,
    requiresSchoolFeature: place.requiresSchoolFeature,
    requiresAcadFlag: place.requiresAcadFlag,
    requiresAnySwitch: place.requiresAnySwitch,
  }
}

const GROUPS = new Map<string, NavItemGroup[]>()

/** Every place the role's frame can draw, as nav groups for the sidebar's ABAC filter. One stable array per role. */
export function v2NavGroups(role: V2Role, visiting?: V2Module): NavItemGroup[] {
  const key = `${role}|${drawsEveryPlace()}|${assignedNow().join()}|${visiting ?? ''}`
  let groups = GROUPS.get(key)
  if (!groups) {
    const own = rolePlaces(role)
    const held = own.dock.flatMap((p) => p.module ?? [])
    const modules = [...new Set(visiting ? [...held, visiting] : held)].flatMap((module) => {
      const m = modulePlaces(module, role)
      return [...m.dock, ...m.more].flatMap((x) => (x.or ? [x, x.or] : [x])).map((x) => ({ ...x, id: `${module}:${x.id}` }))
    })
    groups = [{ id: `v2-${role}`, items: [...own.dock, ...own.more, ...own.last, ...modules].map(toNavItem) }]
    GROUPS.set(key, groups)
  }
  return groups
}

interface V2PlaceRoute {
  /** The design route (`$params` kept). */
  route: string
  /** i18n key under `nav:phoneTabs`, when the frame draws the place. */
  labelKey?: string
  /** The design's word for the place. */
  word: string
}

const PLACE_ROUTES = new Map<V2Role, V2PlaceRoute[]>()

/**
 * Every place the role reaches from its sidebar, dock or a module's places, at its design route. The frame draws no
 * trail on these pages, and a crumb at one of them reads the place's word ("Classes", not the old "Classrooms").
 */
function rolePlaceRoutes(role: V2Role): readonly V2PlaceRoute[] {
  let list = PLACE_ROUTES.get(role)
  if (!list) {
    const found = new Map<string, V2PlaceRoute>()
    const add = (leaf: NavLeaf) => {
      const route = leaf.place ? ROUTES[leaf.place] : undefined
      if (!route || !leaf.place || found.has(route)) return
      found.set(route, { route, labelKey: META[leaf.place]?.labelKey, word: leaf.word ?? leaf.place })
    }
    const visit = (entry: NavEntry) => {
      for (const leaf of entry.choice ?? [entry]) {
        const module = leaf.module as V2Module | undefined
        if (module && MODULES[module]) for (const e of [...MODULES[module].dock, ...MODULES[module].more]) visit(e)
        else add(leaf)
      }
    }
    for (const entry of [...PERSONAS[role].dock, ...PERSONAS[role].more]) visit(entry)
    list = [...found.values()]
    PLACE_ROUTES.set(role, list)
  }
  return list
}

/** The role's place whose design route is exactly this path ($params match any one segment), or null. */
export function placeRouteAt(pathname: string, role: V2Role): V2PlaceRoute | null {
  const segs = pathname.replace(/\/+$/, '').split('/').filter(Boolean)
  return (
    rolePlaceRoutes(role).find((p) => {
      const parts = p.route.split('/').filter(Boolean)
      return parts.length === segs.length && parts.every((part, i) => part.startsWith('$') || part === segs[i])
    }) ?? null
  )
}

/** Module extras whose approved frames draw a trail from their module ("Academics › Timetable"). */
const UNDER_ACADEMICS = ['/academics/timetable']

/** Whether the page is reached through Academics by this role, so its trail starts there. A role with no module level has none. */
export function trailsFromModule(pathname: string, role: V2Role): boolean {
  if (!UNDER_ACADEMICS.some((route) => pathname === route || pathname.startsWith(`${route}/`))) return false
  return [...PERSONAS[role].dock, ...PERSONAS[role].more].some((entry) => (entry.choice ?? [entry]).some((leaf) => leaf.module === 'academics'))
}

/** Whether the path is a place's own page for any role (a driver's Drive, a helper's Trip): the frame draws no trail there. */
export function isPlacePage(pathname: string): boolean {
  return (Object.keys(PERSONAS) as V2Role[]).some((role) => placeRouteAt(pathname, role) !== null)
}
