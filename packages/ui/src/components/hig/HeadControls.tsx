/**
 * A page's own controls in the iPad's head (kit `ipadHead()` `.ih-act`): once
 * the title is under it, the head carries what the page head has on its right.
 * Buttons go through `usePageActions`; a page whose controls are more than
 * buttons (Calendar's steps, views and Schedule) draws them here, and the head
 * shows them, inert until it is titled. The head offers its element through a
 * store on `globalThis`, as the page's actions do, so every remote finds it.
 */
import { useCallback, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface HeadStore {
  element: HTMLElement | null
  /** Pages drawing controls now. */
  users: number
  listeners: Set<() => void>
}

const KEY = '__edforgeHeadControls'

function store(): HeadStore {
  const holder = globalThis as typeof globalThis & { [KEY]?: HeadStore }
  holder[KEY] ??= { element: null, users: 0, listeners: new Set() }
  return holder[KEY]
}

function set(change: Partial<Pick<HeadStore, 'element' | 'users'>>): void {
  Object.assign(store(), change)
  store().listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  store().listeners.add(listener)
  return () => store().listeners.delete(listener)
}

/** The page's controls for the iPad's head; nothing anywhere else, where no head offers a place. */
export function HeadControls({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    set({ users: store().users + 1 })
    return () => set({ users: store().users - 1 })
  }, [])
  const element = useSyncExternalStore(subscribe, () => store().element, () => null)
  return element && createPortal(children, element)
}

/** For the shell's head: whether the page draws controls, and the ref of the element they go in. */
export function useHeadControlsPlace(): [boolean, (element: HTMLElement | null) => void] {
  const used = useSyncExternalStore(subscribe, () => store().users > 0, () => false)
  const place = useCallback((element: HTMLElement | null) => set({ element }), [])
  return [used, place]
}
