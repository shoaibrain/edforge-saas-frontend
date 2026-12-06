/**
 * "Install EdForge" (S1-20). Chrome and Edge fire `beforeinstallprompt` once,
 * often before the account sheet is mounted, so the shell listens from boot
 * (`listenForInstallPrompt()` in bootstrap) and keeps the event here until
 * someone asks. iOS Safari never fires it: there the person adds EdForge from
 * the Share menu, so the hook says `ios` and the sheet shows how. Nothing is
 * offered once EdForge already runs from the home screen.
 */
import { useSyncExternalStore } from 'react'

/** The event Chrome fires when the app can be installed (not in lib.dom). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>
}

/** How this browser installs: its own prompt, Safari's Share menu, or not at all. */
export type InstallWay = 'prompt' | 'ios' | null
export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable'

let deferred: BeforeInstallPromptEvent | null = null
let installed = false
let listening = false
const subscribers = new Set<() => void>()
const notify = () => subscribers.forEach((fn) => fn())

function onBeforeInstallPrompt(event: Event) {
  // Keep the browser's own mini-infobar away; the sheet's row asks instead.
  event.preventDefault()
  deferred = event as BeforeInstallPromptEvent
  notify()
}

function onInstalled() {
  deferred = null
  installed = true
  notify()
}

/** Start keeping `beforeinstallprompt` (idempotent). Call once at boot. */
export function listenForInstallPrompt(target: Window = window): void {
  if (listening || typeof target?.addEventListener !== 'function') return
  listening = true
  target.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  target.addEventListener('appinstalled', onInstalled)
}

/** Test seam: forget the kept event and stop listening. */
export function resetInstallPrompt(target: Window = window): void {
  target.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
  target.removeEventListener('appinstalled', onInstalled)
  deferred = null
  installed = false
  listening = false
  notify()
}

/** Already running from the home screen (Android, desktop, or iOS's own flag). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
}

/** Safari on an iPhone or iPad (iPadOS reports a Mac with touch). Other iOS browsers are left out. */
export function isIosSafari(nav: Navigator = window.navigator): boolean {
  const ua = nav.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|FBAN|FBAV|Instagram/.test(ua)
}

export function installWay(): InstallWay {
  if (installed || isStandalone()) return null
  if (deferred) return 'prompt'
  return typeof navigator !== 'undefined' && isIosSafari() ? 'ios' : null
}

/** Show the browser's install prompt; the event can be used once, so it is dropped after. */
export async function promptInstall(): Promise<InstallOutcome> {
  const event = deferred
  if (!event) return 'unavailable'
  deferred = null
  notify()
  try {
    await event.prompt()
    const { outcome } = await event.userChoice
    return outcome
  } catch {
    return 'unavailable'
  }
}

function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => {
    subscribers.delete(fn)
  }
}

export function useInstallPrompt(): { way: InstallWay; install: () => Promise<InstallOutcome> } {
  const way = useSyncExternalStore(subscribe, installWay, () => null)
  return { way, install: promptInstall }
}
