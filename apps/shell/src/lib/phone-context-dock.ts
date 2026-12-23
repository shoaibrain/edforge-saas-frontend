/**
 * The dock on a list or a record (DK-16, kit/shell.js `contextDock` at the
 * locked design): the page says what its html draws (its Back, its jobs, its
 * More) and this lays the pieces out the way the kit does.
 *
 *   list        Today, the create job, Search   (the area's places when there is no job)
 *   own place   your places, the job as a round button, Search
 *   record      Back, the job or the page's group of buttons, More
 *
 * Phone and iPad only; the desktop has no dock. A list that says nothing the
 * kit would move (no Back, no job, no More) keeps the places dock as it is,
 * so this returns null.
 */
import type { DockBack, DockPlace } from '@edforge/config/dock-place'

export type ContextDevice = 'phone' | 'ipad'

/** What the shell's places dock holds before the page's pieces go in. */
export interface ContextBase {
  /** `root`: the role's own places and you. `module`: Today, the area's places (and you on an iPad). `none`: no places. */
  kind: 'root' | 'module' | 'none'
  /** The lit place; null when the page is none of them. */
  activeId: string | null
  /** The first place's id ("today" on every role's own dock). */
  first: string | null
}

export type ContextPiece =
  /** The Today circle: back to Today; hold it to go anywhere. */
  | { kind: 'today' }
  /** Back, named with where it goes. `close` draws an ✕ and says the words alone (Cancel, Close, Leave for now). */
  | { kind: 'back'; back: DockBack | null; close: boolean }
  /** The area's places. */
  | { kind: 'tabs' }
  /** The list's job as a pill; `quiet` while the page itself asks for something. */
  | { kind: 'pill'; job: string; quiet: boolean }
  /** The page's own group of buttons, in its order, the quiet one first. */
  | { kind: 'group'; jobs: { job: string; filled: boolean }[] }
  /** A job as a round button: tinted on your own place, glass beside a Back or as the quiet aside. */
  | { kind: 'round'; job: string; tint: boolean; glyph: 'plus' | 'pencil' }
  | { kind: 'more' }
  | { kind: 'search' }
  /** Nothing else to offer: a quiet Today in the middle. */
  | { kind: 'today-pill' }
  /** You. `roomy`: on an iPad held upright it gives way (kit `dk-meroom`). */
  | { kind: 'me'; roomy: boolean }

export interface ContextDock {
  pieces: ContextPiece[]
  /** No middle piece: the two ends sit apart (kit `dk-ends`). */
  ends: boolean
}

const CLOSE = /^(Cancel|Close|Leave for now)$/
/** Words that are never a page's job, only the quiet one beside it (kit contextDock). */
const NOT_A_JOB = /^(Notification settings|Edit)$/

type Place = Pick<DockPlace, 'shape' | 'jobs' | 'more' | 'back' | 'asks' | 'places'>

/**
 * The kit's contextDock, piece by piece. `jobs` keys are the words as the
 * page published them (the dock fills their slots later); their order is
 * the html's.
 */
export function contextDock(device: ContextDevice, base: ContextBase, place: Place): ContextDock | null {
  const entries = Object.entries(place.jobs ?? {})
  const styleOf = (s: 'create' | 'filled' | 'quiet' | undefined) => s ?? (place.shape === 'record' ? 'filled' : 'create')
  const held = entries.filter(([, j]) => styleOf(j.style) !== 'create').map(([job, j]) => ({ job, filled: styleOf(j.style) === 'filled' }))
  const acts = entries.filter(([, j]) => styleOf(j.style) === 'create').map(([job]) => job)
  const more = (place.more?.length ?? 0) > 0
  // A record always has a way back: the page's, or the shell's for the route.
  let back: DockBack | null = place.back ?? null
  let hasBack = !!place.back || place.shape === 'record'

  const keeps = place.places ?? (place.shape === 'list' && !place.back && held.length === 0)
  const tabs = keeps && base.kind !== 'none'
  let home = tabs && base.kind === 'module'
  let own = tabs && !home

  if (held.length === 0 && !hasBack && acts.length === 0 && !more) return null
  // Back to Today says the same as the Today place beside it.
  if (hasBack && own && back?.label === 'Today' && base.first === 'today') {
    back = null
    hasBack = false
  }
  if (held.length === 0 && !hasBack && acts.length === 0 && !more) return null

  const job = acts.find((w) => !NOT_A_JOB.test(w)) ?? null
  const aside = acts.find((w) => w !== job) ?? null
  const asks = !!place.asks
  const meThere = base.kind === 'root' || (base.kind === 'module' && device === 'ipad')

  // Your places, but this list isn't one of them (the admin's Students): Today leads and the job names itself.
  if (own && !hasBack && job && base.activeId === null) {
    own = false
    home = device === 'phone'
  }

  if (own && !hasBack) {
    // A list that is one of your own places: the places stay, and on a phone you give way to the job.
    const pieces: ContextPiece[] = [{ kind: 'tabs' }]
    if (job) pieces.push({ kind: 'round', job, tint: !asks, glyph: 'plus' })
    else if (aside) pieces.push({ kind: 'round', job: aside, tint: false, glyph: 'pencil' })
    pieces.push({ kind: 'search' })
    if (!(device === 'phone' && (job || aside))) pieces.push({ kind: 'me', roomy: false })
    return { pieces, ends: false }
  }

  const lead: ContextPiece | null = hasBack ? { kind: 'back', back, close: CLOSE.test(back?.label ?? '') } : home ? { kind: 'today' } : null
  let middle: ContextPiece | null = held.length > 0 ? { kind: 'group', jobs: held } : job ? null : tabs ? { kind: 'tabs' } : null
  let end: ContextPiece | null = more ? { kind: 'more' } : null
  let besideTabs = false
  if (job && held.length === 0) {
    middle = { kind: 'pill', job, quiet: asks }
    if (device === 'ipad' && tabs) besideTabs = true
  }
  if (!end && aside) end = { kind: 'round', job: aside, tint: false, glyph: 'pencil' }
  if (!middle && !end && !(hasBack && back?.label === 'Today')) middle = { kind: 'today-pill' }
  if (!end && held.length === 0) end = { kind: 'search' }

  const pieces: ContextPiece[] = []
  if (lead) pieces.push(lead)
  if (besideTabs) pieces.push({ kind: 'tabs' })
  if (middle) pieces.push(middle)
  if (end) pieces.push(end)
  if (meThere && device === 'ipad' && !hasBack) pieces.push({ kind: 'me', roomy: true })
  return { pieces, ends: !middle }
}
