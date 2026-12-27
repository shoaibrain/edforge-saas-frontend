/**
 * The place under a page's own title for the school's name (kit `schoolLine`).
 * Only the shell knows the person's schools, so the page offers the place and
 * the shell draws the line into it, through a store on `globalThis` that every
 * remote reaches. With one school nothing is drawn and the place takes no room.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { cn } from '../../utils'

interface PlaceStore {
  places: readonly HTMLElement[]
  listeners: Set<() => void>
}

const KEY = '__edforgeSchoolLinePlaces'
const NONE: readonly HTMLElement[] = []

function store(): PlaceStore {
  const holder = globalThis as typeof globalThis & { [KEY]?: PlaceStore }
  holder[KEY] ??= { places: NONE, listeners: new Set() }
  return holder[KEY]
}

function set(places: readonly HTMLElement[]): void {
  store().places = places
  store().listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  store().listeners.add(listener)
  return () => store().listeners.delete(listener)
}

/**
 * A page puts this right under its h1, before the line that says more. A page
 * drawn with the name alone after that line (kit Finance `.f-school`) puts it
 * there and passes `plain`; on a phone the bar then leaves its own line out.
 */
export function PageSchoolLine({ className, plain = false }: { className?: string; plain?: boolean }) {
  const offer = useCallback((element: HTMLDivElement) => {
    set([...store().places, element])
    return () => set(store().places.filter((place) => place !== element))
  }, [])
  return <div ref={offer} data-page-school-line={plain ? 'plain' : ''} className={cn('flex flex-col empty:hidden', className)} />
}

/** For the shell: the places pages offer now. */
export function useSchoolLinePlaces(): readonly HTMLElement[] {
  return useSyncExternalStore(subscribe, () => store().places, () => NONE)
}
