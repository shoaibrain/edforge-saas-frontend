/**
 * The router factory every remote uses (#717 SH-01, HIG spec §11.1 part b).
 *
 * A remote router shares `window.history` with the shell, and TanStack's
 * basepath rewrite prefixes every location it rebuilds. So a Finance router
 * that heard the shell push `/settings/preferences`, or mounted while the URL
 * was there, replaced it with `/finance/settings/preferences` and showed its
 * 404. A router made here never commits, replaces or redirects a location
 * outside its basepath:
 * - it is not told about such a location, so it does not load, render or
 *   redirect while the shell takes the page over;
 * - it reads one as a path no route matches and writes it back unchanged, so
 *   mounting on it leaves the URL alone;
 * - its not-found page renders nothing there, because the shell owns it, nor
 *   while it is still loading its own path after one.
 */
import { createElement, type ComponentType } from 'react'
import {
  createBrowserHistory,
  createRouter,
  joinPaths,
  trimPath,
  useRouter,
  useRouterState,
  type AnyRoute,
  type RouterConstructorOptions,
  type RouterHistory,
} from '@tanstack/react-router'

/** Where a remote router puts a location it does not own. No route matches it. */
const OUTSIDE = '/__outside__'

type RemoteRouterOptions<TRouteTree extends AnyRoute> = RouterConstructorOptions<
  TRouteTree,
  'never',
  false,
  RouterHistory,
  Record<string, unknown>
> & {
  /** The shell mount point, e.g. `/finance`. The factory owns the history and the basepath rewrite. */
  basepath: `/${string}`
  /** The remote's own 404 (MfeNotFoundBoundary), shown only for its own paths. */
  defaultNotFoundComponent: ComponentType
}

function isOutside(pathname: string): boolean {
  return pathname === OUTSIDE || pathname.startsWith(`${OUTSIDE}/`)
}

/** True when `pathname` is the basepath or under it. Case-insensitive, as TanStack's basepath is. */
function ownsPath(basepath: string, pathname: string): boolean {
  const base = `/${trimPath(basepath)}`.toLowerCase()
  const path = pathname.toLowerCase()
  return path === base || path.startsWith(`${base}/`)
}

export function createRemoteRouter<TRouteTree extends AnyRoute>(options: RemoteRouterOptions<TRouteTree>) {
  const NotFound = options.defaultNotFoundComponent
  const base = `/${trimPath(options.basepath)}`
  const owns = (pathname: string) => ownsPath(base, pathname)

  const history = createBrowserHistory()
  const subscribe = history.subscribe
  history.subscribe = (listener) =>
    subscribe((event) => {
      if (owns(event.location.pathname)) listener(event)
    })

  function RemoteNotFound() {
    const router = useRouter()
    // Mounting again on its own path, the router first renders the not-found match it
    // committed for the shell page it last saw, while it loads the new one: wait for it.
    const hide = useRouterState({ select: (state) => state.status === 'pending' || isOutside(state.location.pathname) })
    if (hide || !owns(router.history.location.pathname)) return null
    return createElement(NotFound)
  }

  return createRouter<TRouteTree, 'never', false, RouterHistory, Record<string, unknown>>({
    ...options,
    basepath: undefined,
    history,
    defaultNotFoundComponent: RemoteNotFound,
    rewrite: {
      input: ({ url }) => {
        if (url.pathname.toLowerCase() === base.toLowerCase()) url.pathname = '/'
        else if (owns(url.pathname)) url.pathname = url.pathname.slice(base.length)
        else url.pathname = joinPaths([OUTSIDE, url.pathname])
        return url
      },
      output: ({ url }) => {
        url.pathname = isOutside(url.pathname) ? url.pathname.slice(OUTSIDE.length) || '/' : joinPaths(['/', base, url.pathname])
        return url
      },
    },
  })
}
