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
  dock: {
    list: Record<string, Record<DockDevice, Tokens>> | null
    record: Record<string, Record<string, Tokens>> | null
  }
}

const KINDS = (contract as unknown as { kinds: Kind[] }).kinds

/**
 * Ruling R-9 (23 Dec): only the principal approves money, and the vice
 * principal is the principal's lens without money. Where the contract still
 * names the vice principal on a money kind, the vice principal reads it as a
 * role the contract does not name.
 */
const MONEY_KINDS: ReadonlySet<string> = new Set(['Invoice', 'Payment', 'Contact (family)', 'Fee'])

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

const UNNAMED_LIST: Tokens = ['home', 'tabs', 'search']
const UNNAMED_RECORD: Tokens = ['back', 'home', 'search']

function named(k: Kind, role: DockRole): boolean {
  return !(role === 'vice-principal' && MONEY_KINDS.has(k.kind))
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
    const byDevice = named(k, where.role) ? k.dock.list[where.role] : undefined
    return (byDevice?.[where.device] ?? UNNAMED_LIST).map(toSlot)
  }
  if (!k.record || !k.dock.record) return null
  const byState = named(k, where.role) ? k.dock.record[where.role] : undefined
  const tokens = byState ? (byState[where.state ?? 'default'] ?? byState.default) : undefined
  return (tokens ?? UNNAMED_RECORD).map(toSlot)
}

/** Fills a job's slots with the page's values: `fillJob('Take {amount}', { amount: '$4,500' })`. */
export function fillJob(job: string, values: Readonly<Record<string, string>> = {}): string {
  return job.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole)
}
