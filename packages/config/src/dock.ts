/**
 * The dock that knows where you are (DK-16), read from the approved contract
 * (`dock-contract.json`, copied from the design by `scripts/nav/dock.mjs`).
 *
 * A page says where you are (a list or a record of one Ed-Fi kind, and the
 * record's state); the contract says what the dock holds there for the
 * signed-in role. Pages never pick their own dock buttons: they only supply
 * the words' values ("{amount}") and what each job does.
 */
import contract from './dock-contract.json'

/** The roles the contract names. `self` is a staff member on their own record. */
export type DockRole =
  | 'admin'
  | 'principal'
  | 'vice-principal'
  | 'teacher'
  | 'accountant'
  | 'parent'
  | 'student'
  | 'staff'
  | 'self'
  | 'nurse'
  | 'warden'
  | 'driver'
  | 'helper'
  | 'librarian'
  | 'caretaker'

export type DockDevice = 'phone' | 'ipad'

/**
 * One piece of the dock, in reading order.
 * - `home`: the Today circle (hold it for Go to).
 * - `tabs`: the area's places.
 * - `back`: named with where it goes (hold it for Go to).
 * - `job`: the page's job. `create` is a list's create pill, `filled` the
 *   record's one filled button, `quiet` its quiet partner. `job` is the
 *   contract's words with slots ("Take {amount}"); it is also the key the
 *   page's handler is published under.
 */
export type DockSlot =
  | { type: 'home' | 'tabs' | 'search' | 'back' | 'more' }
  | { type: 'job'; style: 'create' | 'filled' | 'quiet'; job: string }

export interface DockWhere {
  shape: 'list' | 'record'
  /** The Ed-Fi kind as the contract names it ("Student", "Invoice"). */
  kind: string
  role: DockRole
  device: DockDevice
  /** A record's state ("owes"); absent or unknown reads `default`. */
  state?: string
}

type Tokens = string[]
interface Kind {
  kind: string
  edfi: string
  list: string | null
  record: string | null
  create: { label: string; task: string; roles: string[] } | null
  /** The record's More items per role, in the approved order. */
  more: Record<string, Tokens>
  dock: {
    list: Record<string, Record<DockDevice, Tokens>> | null
    /** A state's dock is one list for both devices, or one per device where they differ. */
    record: Record<string, Record<string, Tokens | Record<DockDevice, Tokens>>> | null
  }
}

const KINDS = (contract as unknown as { kinds: Kind[] }).kinds

/** The design commit the contract was copied from. */
export const DOCK_DESIGN: string = (contract as unknown as { design: string }).design

export function dockKinds(): readonly string[] {
  return KINDS.map((k) => k.kind)
}

export function dockKind(kind: string): Kind | undefined {
  return KINDS.find((k) => k.kind === kind)
}

function toSlot(token: string): DockSlot {
  const at = token.indexOf(':')
  if (at === -1) return { type: token as 'home' | 'tabs' | 'search' | 'back' | 'more' }
  const prefix = token.slice(0, at)
  const job = token.slice(at + 1)
  return { type: 'job', style: prefix === 'job' ? 'create' : (prefix as 'filled' | 'quiet'), job }
}

const UNNAMED_RECORD: Tokens = ['back', 'home', 'search']

/** Everyone but families: the contract's `*staff`. */
function isStaff(role: DockRole): boolean {
  return role !== 'parent' && role !== 'student'
}

/**
 * A role the contract does not name reads its wildcards the way the
 * design's build does (language/dock/build.mjs): the create pill when the
 * create's roles take in everyone (`*all`) or every staff member (`*staff`),
 * and More when `*all` has one.
 */
function createFor(k: Kind, role: DockRole): boolean {
  const roles = k.create?.roles ?? []
  return roles.includes(role) || roles.includes('*all') || (roles.includes('*staff') && isStaff(role))
}

function unnamedList(k: Kind, device: DockDevice): Tokens {
  const create = k.create?.label
  return device === 'phone' ? ['home', create ? `job:${create}` : 'tabs', 'search'] : ['home', 'tabs', ...(create ? [`job:${create}`] : []), 'search']
}

/**
 * The dock for this place, slot by slot; null when the kind has no such
 * shape (a kind with no list, or no record of its own).
 */
export function dockFor(where: DockWhere): DockSlot[] | null {
  const k = dockKind(where.kind)
  if (!k) return null
  if (where.shape === 'list') {
    if (!k.list || !k.dock.list) return null
    const named = k.dock.list[where.role]?.[where.device]
    if (named) return named.map(toSlot)
    return (createFor(k, where.role) ? unnamedList(k, where.device) : unnamedList({ ...k, create: null }, where.device)).map(toSlot)
  }
  if (!k.record || !k.dock.record) return null
  const byState = k.dock.record[where.role]
  const entry = byState ? (byState[where.state ?? 'default'] ?? byState.default) : undefined
  const tokens = entry === undefined ? undefined : Array.isArray(entry) ? entry : entry[where.device]
  if (tokens) return tokens.map(toSlot)
  return (dockMore(where.kind, where.role).length > 0 ? ['back', 'more'] : UNNAMED_RECORD).map(toSlot)
}

/** The record's More items for the role, with slots, in the approved order; empty when it has none. */
export function dockMore(kind: string, role: DockRole): readonly string[] {
  const more = dockKind(kind)?.more ?? {}
  return more[role] ?? more['*all'] ?? []
}

/** Fills a job's slots with the page's values: `fillJob('Take {amount}', { amount: '$4,500' })`. */
export function fillJob(job: string, values: Readonly<Record<string, string>> = {}): string {
  return job.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole)
}

