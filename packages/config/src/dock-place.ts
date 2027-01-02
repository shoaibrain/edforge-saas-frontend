/**
 * Where the page on screen is, for the shell's frame (DK-16). A v2 page says
 * its shape once, on mount: a list, a record or a task, and the contract's
 * Ed-Fi kind. The shell draws the frame from it: the dock for a list or a
 * record, and for a task the title bar with no dock (the task kit owns the
 * foot). A page that says nothing keeps the frame its route had before v2.
 */
import { useLayoutEffect, useRef, useSyncExternalStore, type ComponentType } from 'react'
import type { AppPath } from './back'

type Glyph = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>

/** What one of the page's jobs does. A job the page gives no handler is never drawn: there is no dead button. */
export interface DockJobAction {
  onPress: () => void
  /** The words drawn, where the page has them in the reader's language. The job's key stays the design's English. */
  label?: string
  /** The glyph beside the words on an iPad. A phone shows words alone unless `phoneGlyph` is set. */
  icon?: Glyph
  /** The design's phone button carries the glyph too (Messages' New conversation), so the phone's pill draws it. */
  phoneGlyph?: boolean
  /** The screen's own frame draws this job though the contract has no word for it (the notice board's New notice). Never for a money job. */
  drawn?: boolean
  /** @default true */
  enabled?: boolean
  /**
   * How the page's html draws it (kit contextDock). `create`: the list's one
   * job, a pill (a round button on one of your own places). `filled` and
   * `quiet`: the buttons a page hands the dock as a group (kit
   * `dockActions`), the quiet one first. Default: `create` on a list,
   * `filled` on a record.
   */
  style?: 'create' | 'filled' | 'quiet'
  /** A list job that adds nothing ("Send 2 receipts"): a phone keeps its words, where a + would not say it. */
  words?: boolean
}

/** One row of the record's More menu: Edit first, the rare ones next, the destructive one last. */
export interface DockMoreItem {
  label: string
  onPress: () => void
  icon?: Glyph
  destructive?: boolean
  /** A thin line above this row, where the html draws one (kit `more(['-'])`). */
  divided?: boolean
}

export interface DockBack {
  /** Where Back goes, in words: "Students". VoiceOver hears "Back to Students". */
  label: string
  href?: AppPath
  onPress?: () => void
}

export type DockShape = 'list' | 'record' | 'task'

/**
 * A list's search from the dock (DK-13, kit `finder`): the dock's Search opens
 * a field in the dock that narrows this list as you type, with the rest of the
 * school offered above it. The page draws no field of its own on a phone or an
 * iPad (`useDockOwnsSearch`).
 */
export interface DockFind {
  /** The field's words, and the search button's name: "Class or teacher". */
  placeholder: string
  /** The list's query now. */
  value: string
  onChange: (value: string) => void
  /** How many of this list's rows match `value`; left out while the list is loading. */
  matches?: number
  /** A preset narrows the list too: with no match, offer the whole list. */
  wider?: { label: string; onPress: () => void }
}

export interface DockPlace {
  shape: DockShape
  /** The contract's Ed-Fi kind ("Student", "Invoice"). */
  kind: string
  /** The record's state ("owes"); absent reads `default`. */
  state?: string
  /** The words' values: `{ amount: '$4,500', name: 'Sarah' }`. */
  values?: Readonly<Record<string, string>>
  /** Handlers by the job's words, the create pill's too: `{ 'Take {amount}': {...}, 'Admit a student': {...} }`. */
  jobs?: Readonly<Record<string, DockJobAction>>
  /** The record's More. Absent or empty: no More circle. */
  more?: readonly DockMoreItem[]
  /** A record's way back. Absent: the shell's back for the route. */
  back?: DockBack
  /** The signed-in staff member's own record (the contract's `self`). */
  self?: boolean
  /**
   * A task whose drawing frosts its title bar (kit `.tbar.ef-glass`: Add
   * staff, Add route, Allocate a bed). Default: the bar is clear at rest.
   */
  titleBar?: 'glass'
  /**
   * The page itself shows the one filled button right now (Try again, Find a
   * cover), so the dock's job steps down to quiet (P-2).
   */
  asks?: boolean
  /**
   * The dock keeps the area's places beside the job. Default: a list without
   * a Back does; a page reached by Back, a record, or a page that hands the
   * dock a group of buttons trades them (kit `pushed`).
   */
  places?: boolean
  /**
   * A list's search circle is named for what it finds, the list's search
   * placeholder ("Name, ID or parent"). Default: "Search".
   */
  searchLabel?: string
  /** A list's own search, opened in the dock. */
  find?: DockFind
  /**
   * A page built on the record kit keeps that kit's More look in the dock
   * (kit `am-pop`); other pages take the dock's own menu (kit `pt-menu`).
   */
  moreLook?: 'record'
}

export interface DockPlaceHandle {
  update: (next: DockPlace) => void
  release: () => void
}

interface DockStore {
  stack: { value: DockPlace }[]
  ownsSearch: boolean
  ownsBack: boolean
  listeners: Set<() => void>
}

const DOCK_KEY = '__edforgeDockPlace'

function dockStore(): DockStore {
  const holder = globalThis as typeof globalThis & { [DOCK_KEY]?: DockStore }
  holder[DOCK_KEY] ??= { stack: [], ownsSearch: false, ownsBack: false, listeners: new Set() }
  return holder[DOCK_KEY]
}

function notifyDock(): void {
  dockStore().listeners.forEach((listener) => listener())
}

function sameJobs(a: DockPlace['jobs'] = {}, b: DockPlace['jobs'] = {}): boolean {
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  // The order is the order the html draws them in, so it is part of the frame.
  return (
    ka.length === kb.length &&
    ka.every((k, i) => kb[i] === k && a[k].label === b[k].label && a[k].icon === b[k].icon && a[k].style === b[k].style && (a[k].enabled ?? true) === (b[k].enabled ?? true))
  )
}

function sameMore(a: DockPlace['more'] = [], b: DockPlace['more'] = []): boolean {
  return a.length === b.length && a.every((m, i) => m.label === b[i].label && m.icon === b[i].icon && !!m.destructive === !!b[i].destructive && !!m.divided === !!b[i].divided)
}

function sameValues(a: DockPlace['values'] = {}, b: DockPlace['values'] = {}): boolean {
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
}

function sameFind(a: DockPlace['find'], b: DockPlace['find']): boolean {
  return a?.placeholder === b?.placeholder && a?.value === b?.value && a?.matches === b?.matches && a?.wider?.label === b?.wider?.label
}

/** True when the two draw the same frame; only handlers differ. */
export function samePlace(a: DockPlace, b: DockPlace): boolean {
  return (
    a.shape === b.shape &&
    a.kind === b.kind &&
    a.state === b.state &&
    !!a.self === !!b.self &&
    !!a.asks === !!b.asks &&
    a.titleBar === b.titleBar &&
    a.places === b.places &&
    a.searchLabel === b.searchLabel &&
    sameFind(a.find, b.find) &&
    a.moreLook === b.moreLook &&
    sameValues(a.values, b.values) &&
    sameJobs(a.jobs, b.jobs) &&
    sameMore(a.more, b.more) &&
    a.back?.label === b.back?.label &&
    a.back?.href === b.back?.href &&
    !a.back?.onPress === !b.back?.onPress
  )
}

/**
 * While a page is on screen, tell the shell where you are. A stack, so the
 * next page publishing before the last releases hands back cleanly. A new
 * value that draws the same frame (handlers only) is swapped in without a
 * redraw.
 */
export function publishDockPlace(value: DockPlace): DockPlaceHandle {
  const entry = { value }
  dockStore().stack.push(entry)
  notifyDock()
  return {
    update: (next) => {
      const quiet = samePlace(entry.value, next)
      entry.value = next
      if (!quiet) notifyDock()
    },
    release: () => {
      const { stack } = dockStore()
      const at = stack.indexOf(entry)
      if (at === -1) return
      stack.splice(at, 1)
      notifyDock()
    },
  }
}

/** The place the page on screen published, or null. */
export function getDockPlace(): DockPlace | null {
  const { stack } = dockStore()
  return stack.length > 0 ? stack[stack.length - 1].value : null
}

export function subscribeDock(listener: () => void): () => void {
  const { listeners } = dockStore()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * A page's hook: says where you are while mounted (null says nothing). Before
 * the first paint, so the frame never shows the old shape for a frame.
 */
export function useDockPlace(place: DockPlace | null): void {
  const handle = useRef<DockPlaceHandle | null>(null)
  const on = place !== null
  useLayoutEffect(() => {
    if (!on) return
    return () => {
      handle.current?.release()
      handle.current = null
    }
  }, [on])
  useLayoutEffect(() => {
    if (!place) return
    if (handle.current) handle.current.update(place)
    else handle.current = publishDockPlace(place)
  })
}

/** The shell's read of where the page on screen is. */
export function useDockPlaceValue(): DockPlace | null {
  return useSyncExternalStore(subscribeDock, getDockPlace, getDockPlace)
}

/** The shell says while a dock with its search circle is on screen (phone and iPad; never on a task). */
export function setDockOwnsSearch(on: boolean): void {
  if (dockStore().ownsSearch === on) return
  dockStore().ownsSearch = on
  notifyDock()
}

export function dockOwnsSearch(): boolean {
  return dockStore().ownsSearch
}

/** True while the dock's search circle is the page's search, so a list draws no search field of its own (DK-13). */
export function useDockOwnsSearch(): boolean {
  return useSyncExternalStore(subscribeDock, dockOwnsSearch, dockOwnsSearch)
}

/** The shell says while the dock leads with Back (phone and iPad): a page with Back carries it there, never in its bar too. */
export function setDockOwnsBack(on: boolean): void {
  if (dockStore().ownsBack === on) return
  dockStore().ownsBack = on
  notifyDock()
}

export function dockOwnsBack(): boolean {
  return dockStore().ownsBack
}

/** True while the dock's Back is the page's way back, so no bar draws a "‹ Students" of its own (design 2.0.2, DK-16). */
export function useDockOwnsBack(): boolean {
  return useSyncExternalStore(subscribeDock, dockOwnsBack, dockOwnsBack)
}

/** A v2 page's ask of the frame: the kit's page margins around it (kit `.page`); `wide` drops the max width (`.page.wide`). */
export interface FramePage {
  wide?: boolean
}

interface PageStore {
  stack: { value: FramePage }[]
  listeners: Set<() => void>
}

const PAGE_KEY = '__edforgeFramePage'

function pageStore(): PageStore {
  const holder = globalThis as typeof globalThis & { [PAGE_KEY]?: PageStore }
  holder[PAGE_KEY] ??= { stack: [], listeners: new Set() }
  return holder[PAGE_KEY]
}

function notifyPage(): void {
  pageStore().listeners.forEach((listener) => listener())
}

function getFramePage(): FramePage | null {
  const { stack } = pageStore()
  return stack.length > 0 ? stack[stack.length - 1].value : null
}

function subscribePage(listener: () => void): () => void {
  const { listeners } = pageStore()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * A v2 page's hook: while mounted, the frame draws the kit's page margins
 * around it, so no page keeps its own copy. A v1 page never calls it and
 * keeps the margins it draws itself.
 */
export function useFramePage(page: FramePage = {}): void {
  const wide = !!page.wide
  useLayoutEffect(() => {
    const entry = { value: { wide } }
    pageStore().stack.push(entry)
    notifyPage()
    return () => {
      const { stack } = pageStore()
      const at = stack.indexOf(entry)
      if (at !== -1) stack.splice(at, 1)
      notifyPage()
    }
  }, [wide])
}

/** The frame's read: the page margins the page on screen asked for, or null for a page that draws its own. */
export function useFramePageValue(): FramePage | null {
  return useSyncExternalStore(subscribePage, getFramePage, getFramePage)
}
