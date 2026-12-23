/**
 * The v2 place pages this build carries (pages/v2/<place>/index.tsx, with
 * the roles it is built for in roles.ts beside it; see pages/v2/README.md).
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { V2Role } from './nav-v2'

type Loader = () => Promise<{ default: ComponentType }>

export interface V2PageSource {
  /** Place id -> the roles its page is built for. */
  roles: Readonly<Record<string, readonly V2Role[]>>
  /** Place id -> its page. */
  loaders: Readonly<Record<string, Loader>>
}

/** `./today/index.tsx` -> `today`. */
const placeOf = (key: string) => /^\.\/([a-z0-9-]+)\/(?:index\.tsx|roles\.ts)$/.exec(key)?.[1] ?? null

function bundlerPages(): V2PageSource {
  // Rspack reads these calls at build time; Vitest has none, and tests pass their own source.
  // A typeof guard won't do: Rspack folds `typeof import.meta.webpackContext` to a constant.
  if (import.meta.env.MODE === 'test') return { roles: {}, loaders: {} }
  const roles = import.meta.webpackContext!('../pages/v2', { recursive: true, regExp: /^\.\/[a-z0-9-]+\/roles\.ts$/ })
  const pages = import.meta.webpackContext!('../pages/v2', { recursive: true, regExp: /^\.\/[a-z0-9-]+\/index\.tsx$/, mode: 'lazy' })
  const source: { roles: Record<string, readonly V2Role[]>; loaders: Record<string, Loader> } = { roles: {}, loaders: {} }
  for (const key of pages.keys()) {
    const place = placeOf(key)
    if (place) source.loaders[place] = () => pages(key)
  }
  for (const key of roles.keys()) {
    const place = placeOf(key)
    const listed = (roles(key) as { roles?: readonly V2Role[] }).roles
    if (place && source.loaders[place] && Array.isArray(listed)) source.roles[place] = listed
  }
  return source
}

const PAGES = bundlerPages()
const LAZY = new Map<Loader, LazyExoticComponent<ComponentType>>()

const WIRED = new Set<string>()

/** The router renders this place's route through placePage (components/layout/PlacePage). */
export function wirePlace(place: string): void {
  WIRED.add(place)
}

/** A route of the router shows this place's v2 page, so a link may open it there. */
export function isPlaceWired(place: string): boolean {
  return WIRED.has(place)
}

/** The place has a v2 page built for this role. */
export function hasV2Page(place: string, role: V2Role, source: V2PageSource = PAGES): boolean {
  return !!source.loaders[place] && (source.roles[place] ?? []).includes(role)
}

/** The places this build has a v2 page for, whatever the role. */
export function v2PagePlaces(source: V2PageSource = PAGES): string[] {
  return Object.keys(source.roles).sort()
}

/** The v2 page for the place and role, or null: today's page stays. */
export function v2PageFor(place: string, role: V2Role, source: V2PageSource = PAGES): LazyExoticComponent<ComponentType> | null {
  if (!hasV2Page(place, role, source)) return null
  const load = source.loaders[place]
  let page = LAZY.get(load)
  if (!page) {
    page = lazy(load)
    LAZY.set(load, page)
  }
  return page
}
