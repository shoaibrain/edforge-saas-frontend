/**
 * Phone chrome channel (#717 plan §1.3, constraint C1).
 *
 * A page tells the shell which kind of screen it is: a root (the shell header
 * shows its large title; on its side, one trailing action) or a pushed screen
 * (the page draws its own bar and the shell header hides), and whether the tab
 * bar hides. `MobilePageFrame` publishes while it is mounted; the shell's
 * `AppShell` and `TopBar` read the top of the stack. A stack, so a frame
 * nested in another, or the next page's frame mounting before the last one
 * unmounts, hands back the value under it when it goes.
 *
 * The shell also registers the element its landscape root header keeps for
 * the page's trailing action, so the page can portal into it.
 *
 * A pushed screen also declares its primary action and at most one secondary
 * here (#756 §4.2), so the dock can show them without knowing the screen. A
 * handler that changes between renders is swapped in place without telling
 * the listeners: only what the dock draws (label, icon, enabled) notifies.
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
  /** Root screens: the one quiet line under the large title ("Wednesday, 1 Poush · Second term"). */
  subtitle?: string
  hideTabBar: boolean
  /** The page has a sticky accessory (the list toolbar): the compact bar drops its hairline above it (#756 §5). */
  accessory?: boolean
  /** The page's primary action: a pushed screen's pill in the dock; on a root page, the pill at the end of the phone's bar and the button in the iPad head. */
  primaryAction?: PhoneChromeAction
  /** Root pages: false once the primary action has scrolled out of view, which turns the dock's round button into that action. */
  primaryActionInView?: boolean
  /** Pushed screens: at most one secondary action, a circle beside the pill. */
  secondaryAction?: PhoneChromeAction
  /** Pushed screens: the dock's lead does this instead of going back, in words (a list's selection mode: "Done"). */
  back?: PhoneChromeAction
  /**
   * A task screen (FS-8): the shell's task bar reads its short title, Cancel and,
   * on a phone with no save bar, its one filled button. Absent: the bar shows
   * `title` and Cancel goes back.
   */
  task?: PhoneChromeTask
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

interface Entry {
  value: PhoneChrome
}

interface Store {
  stack: Entry[]
  slot: HTMLElement | null
  listeners: Set<() => void>
}

const STORE_KEY = '__edforgePhoneChrome'

function store(): Store {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: Store }
  holder[STORE_KEY] ??= { stack: [], slot: null, listeners: new Set() }
  return holder[STORE_KEY]
}

function notify(): void {
  store().listeners.forEach((listener) => listener())
}

function sameAction(a: PhoneChromeAction | undefined, b: PhoneChromeAction | undefined): boolean {
  if (!a || !b) return a === b
  return a.label === b.label && a.icon === b.icon && (a.enabled ?? true) === (b.enabled ?? true)
}

function sameTask(a: PhoneChromeTask | undefined, b: PhoneChromeTask | undefined): boolean {
  if (!a || !b) return a === b
  return a.title === b.title && !a.onCancel === !b.onCancel && sameAction(a.done, b.done)
}

function same(a: PhoneChrome, b: PhoneChrome): boolean {
  return (
    a.chrome === b.chrome &&
    a.title === b.title &&
    a.subtitle === b.subtitle &&
    a.hideTabBar === b.hideTabBar &&
    (a.accessory ?? false) === (b.accessory ?? false) &&
    a.primaryActionInView === b.primaryActionInView &&
    sameAction(a.primaryAction, b.primaryAction) &&
    sameAction(a.secondaryAction, b.secondaryAction) &&
    sameAction(a.back, b.back) &&
    sameTask(a.task, b.task)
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

/** The shell's landscape root header registers its trailing slot here (null when it goes). */
export function setPhoneChromeSlot(slot: HTMLElement | null): void {
  if (store().slot === slot) return
  store().slot = slot
  notify()
}

export function getPhoneChromeSlot(): HTMLElement | null {
  return store().slot
}
