/**
 * Phone chrome channel (#717 plan §1.3, constraint C1).
 *
 * A page tells the shell which kind of screen it is: a root (the shell header
 * shows its large title) or a pushed screen
 * (the page draws its own bar and the shell header hides), and whether the tab
 * bar hides. `MobilePageFrame` publishes while it is mounted; the shell's
 * `AppShell` and `TopBar` read the top of the stack. A stack, so a frame
 * nested in another, or the next page's frame mounting before the last one
 * unmounts, hands back the value under it when it goes.
 *
 * A pushed screen also declares its primary action and at most one secondary
 * here (#756 §4.2), so the dock can show them without knowing the screen. A
 * handler that changes between renders is swapped in place without telling
 * the listeners: only what the dock draws (label, icon, enabled) notifies.
 *
 * Separately, a screen publishes the actions its top bar carries (FS-7; kit
 * `phoneBar()` `.pact`, `ipadHead()` `.ih-act`): on a phone they sit at the
 * bar's end, before you; on a tablet in the hand the head shows them once the
 * title is under it (or at rest, when the page leaves them out of its own
 * head); a desktop bar carries none, they live in the page head. Every device
 * publishes, so this is its own stack beside the phone chrome.
 *
 * State lives on `globalThis`, so the shell and every remote see one stack
 * even if a remote ever bundles its own copy of this module.
 */
import type { ComponentType } from 'react'

export type PhoneChromeKind = 'root' | 'pushed'

export interface PhoneChromeAction {
  /** What the action does, in plain words: "Take attendance". Also the secondary circle's accessible name. */
  label: string
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
  onPress: () => void
  /** @default true */
  enabled?: boolean
}

export interface PhoneChrome {
  /** Absent: the shell keeps its own header for the route, as before C1. */
  chrome?: PhoneChromeKind
  title: string
  /** A root screen whose page draws its own large title (and registers it as the bar's title part): the shell draws the bar alone. */
  ownTitle?: boolean
  /** A root screen about money sets its large title tighter (kit Finance .f-lt). */
  tight?: boolean
  hideTabBar: boolean
  /** The page has a sticky accessory (the list toolbar): the compact bar drops its hairline above it (#756 §5). */
  accessory?: boolean
  /** The page's primary action: a pushed screen's pill, or on a root page the dock's round button once the action has scrolled out of view. */
  primaryAction?: PhoneChromeAction
  /** Root pages: false once the primary action has scrolled out of view, which turns the dock's round button into that action. */
  primaryActionInView?: boolean
  /** Pushed screens: at most one secondary action, a circle beside the pill. */
  secondaryAction?: PhoneChromeAction
  /** Pushed screens: the dock's lead does this instead of going back, in words (a list's selection mode: "Done"). */
  back?: PhoneChromeAction
  /** A pushed screen on a tablet in the hand, or a task's done step: the glass back pill, "‹ Students" (kit `ipadHead()` `.pback`). */
  pageBack?: PhoneChromePageBack
  /**
   * A task screen (FS-8): the shell's task bar reads its short title, Cancel and,
   * on a phone with no save bar, its one filled button. Absent: the bar shows
   * `title` and Cancel goes back.
   */
  task?: PhoneChromeTask
  /**
   * A task route's last step (Admit's "admitted" view): the task is over, so
   * the shell draws a pushed screen instead of the task bar: `pageBack` as the
   * way back, the task's name as the large title, and no dock.
   */
  taskDone?: boolean
}

export interface PhoneChromePageBack {
  /** The previous screen's name, never just "Back". */
  label: string
  href?: string
  onPress?: () => void
  /** Show the ‹ chevron. Off for "Cancel". @default true */
  chevron?: boolean
}

export interface PhoneChromeTask {
  /** The task's short name for the bar; defaults to `title`. */
  title?: string
  /** Leaves the task (the page asks first when work is unsaved). */
  onCancel?: () => void
  /** Phone only: the filled button at the bar's end, when the task has no save bar. */
  done?: PhoneChromeAction
}

export interface PhoneChromeHandle {
  update: (next: PhoneChrome) => void
  release: () => void
}

/** One action in the top bar. */
export interface BarAction extends PhoneChromeAction {
  /** The phone bar's short word ("Admit"), where `label` ("Admit a student") is too long; `label` stays its name. */
  short?: string
  /**
   * `filled`: the screen's one filled button (P-2; a second is drawn plain).
   * `plain`: tint words. `circle`: a 36px glass circle with the icon, named by `label`.
   * @default 'plain'
   */
  kind?: 'filled' | 'plain' | 'circle'
}

export interface PageActions {
  /** At most two, in reading order: the filled one last. */
  actions: BarAction[]
  /**
   * A tablet in the hand: the head carries the actions at rest, and the page
   * leaves them out of its own head (kit `ipadAction`). Otherwise the head
   * shows them, inert until then, once the title is under it (kit `action`).
   */
  ipadAtRest?: boolean
}

export interface PageActionsHandle {
  update: (next: PageActions) => void
  release: () => void
}

interface Entry {
  value: PhoneChrome
}

interface ActionsEntry {
  value: PageActions
}

interface Store {
  stack: Entry[]
  actions?: ActionsEntry[]
  taskBar?: boolean
  listeners: Set<() => void>
}

const STORE_KEY = '__edforgePhoneChrome'

function store(): Store {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: Store }
  holder[STORE_KEY] ??= { stack: [], listeners: new Set() }
  return holder[STORE_KEY]
}

function notify(): void {
  store().listeners.forEach((listener) => listener())
}

function sameAction(a: PhoneChromeAction | undefined, b: PhoneChromeAction | undefined): boolean {
  if (!a || !b) return a === b
  return a.label === b.label && a.icon === b.icon && (a.enabled ?? true) === (b.enabled ?? true)
}

function samePageBack(a: PhoneChromePageBack | undefined, b: PhoneChromePageBack | undefined): boolean {
  if (!a || !b) return a === b
  return a.label === b.label && a.href === b.href && !a.onPress === !b.onPress && (a.chevron ?? true) === (b.chevron ?? true)
}

function sameTask(a: PhoneChromeTask | undefined, b: PhoneChromeTask | undefined): boolean {
  if (!a || !b) return a === b
  return a.title === b.title && !a.onCancel === !b.onCancel && sameAction(a.done, b.done)
}

function sameBarAction(a: BarAction, b: BarAction): boolean {
  return sameAction(a, b) && a.short === b.short && (a.kind ?? 'plain') === (b.kind ?? 'plain')
}

function sameActions(a: PageActions, b: PageActions): boolean {
  return (
    (a.ipadAtRest ?? false) === (b.ipadAtRest ?? false) &&
    a.actions.length === b.actions.length &&
    a.actions.every((action, i) => sameBarAction(action, b.actions[i]))
  )
}

function same(a: PhoneChrome, b: PhoneChrome): boolean {
  return (
    a.chrome === b.chrome &&
    a.title === b.title &&
    a.hideTabBar === b.hideTabBar &&
    (a.tight ?? false) === (b.tight ?? false) &&
    (a.accessory ?? false) === (b.accessory ?? false) &&
    a.primaryActionInView === b.primaryActionInView &&
    sameAction(a.primaryAction, b.primaryAction) &&
    sameAction(a.secondaryAction, b.secondaryAction) &&
    sameAction(a.back, b.back) &&
    samePageBack(a.pageBack, b.pageBack) &&
    sameTask(a.task, b.task) &&
    (a.taskDone ?? false) === (b.taskDone ?? false)
  )
}

export function publishPhoneChrome(value: PhoneChrome): PhoneChromeHandle {
  const entry: Entry = { value }
  store().stack.push(entry)
  notify()
  return {
    update: (next) => {
      const quiet = same(entry.value, next)
      entry.value = next
      if (!quiet) notify()
    },
    release: () => {
      const { stack } = store()
      const index = stack.indexOf(entry)
      if (index === -1) return
      stack.splice(index, 1)
      notify()
    },
  }
}

/** The chrome the page on screen declared, or null when it declared none. */
export function getPhoneChrome(): PhoneChrome | null {
  const { stack } = store()
  return stack.length > 0 ? stack[stack.length - 1].value : null
}

export function subscribePhoneChrome(listener: () => void): () => void {
  const { listeners } = store()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The shell says while it draws a task screen's bar (FS-8), so a page frame
 * leaves out its own bar and title: one title and one Cancel per screen.
 */
export function setShellTaskBar(on: boolean): void {
  if (!!store().taskBar === on) return
  store().taskBar = on
  notify()
}

export function getShellTaskBar(): boolean {
  return !!store().taskBar
}

function actionsStack(): ActionsEntry[] {
  const s = store()
  s.actions ??= []
  return s.actions
}

/** While a screen shows, publish the actions its top bar carries; the last published wins. */
export function publishPageActions(value: PageActions): PageActionsHandle {
  const entry: ActionsEntry = { value }
  actionsStack().push(entry)
  notify()
  return {
    update: (next) => {
      const quiet = sameActions(entry.value, next)
      entry.value = next
      if (!quiet) notify()
    },
    release: () => {
      const stack = actionsStack()
      const index = stack.indexOf(entry)
      if (index === -1) return
      stack.splice(index, 1)
      notify()
    },
  }
}

/** The actions the screen on show published for its top bar, or null. */
export function getPageActions(): PageActions | null {
  const stack = actionsStack()
  return stack.length > 0 ? stack[stack.length - 1].value : null
}
