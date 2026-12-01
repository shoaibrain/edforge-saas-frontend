/**
 * SH-01 (HIG spec §11.1 part b): a shell router and a remote router on one
 * window. The remote never rewrites, redirects or renders a path it does not
 * own, whether the shell leaves it mounted or it mounts there.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  redirect,
  RouterProvider,
  type AnyRouter,
} from '@tanstack/react-router'
import { createRemoteRouter } from '../remote-router'

const routers: AnyRouter[] = []
const notFoundRenders: string[] = []

function financeRouter() {
  const root = createRootRoute({ component: () => <Outlet /> })
  const tree = root.addChildren([
    createRoute({
      getParentRoute: () => root,
      path: '/',
      component: () => <Link to="/payments">Payments link</Link>,
    }),
    createRoute({ getParentRoute: () => root, path: '/payments', component: () => <p>Finance payments</p> }),
    // Same paths as shell pages: a remote that read the shell's location as its own would render or redirect here.
    createRoute({ getParentRoute: () => root, path: '/settings/preferences', component: () => <p>Finance trap</p> }),
    createRoute({ getParentRoute: () => root, path: '/dashboard', beforeLoad: () => { throw redirect({ to: '/' }) } }),
  ])
  const router = createRemoteRouter({
    routeTree: tree,
    basepath: '/finance',
    defaultNotFoundComponent: () => {
      notFoundRenders.push(window.location.pathname)
      return <p>Finance not found</p>
    },
  })
  routers.push(router)
  return router
}

/** Created after the remote here; the remote's history still sees the shell's pushes, as in the app. */
function shellRouter(remote: AnyRouter) {
  const root = createRootRoute({ component: () => <Outlet /> })
  const tree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/finance/$', component: () => <RouterProvider router={remote} /> }),
    createRoute({ getParentRoute: () => root, path: '/settings/preferences', component: () => <p>Shell preferences</p> }),
    createRoute({ getParentRoute: () => root, path: '/dashboard', component: () => <p>Shell dashboard</p> }),
  ])
  const router = createRouter({ routeTree: tree })
  routers.push(router)
  return router
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30))
  })
}

afterEach(() => {
  notFoundRenders.length = 0
  cleanup()
  while (routers.length) routers.pop()!.history.destroy()
})

describe('createRemoteRouter', () => {
  it('lets the shell leave a mounted remote: the URL stays the shell’s, there and back and again', async () => {
    window.history.replaceState(null, '', '/finance/payments')
    const remote = financeRouter()
    const shell = shellRouter(remote)
    render(<RouterProvider router={shell} />)
    await screen.findByText('Finance payments')

    await act(() => shell.navigate({ to: '/settings/preferences' }))
    await screen.findByText('Shell preferences')
    await settle()
    expect(window.location.pathname).toBe('/settings/preferences')
    expect(screen.queryByText('Finance trap')).toBeNull()

    act(() => window.history.back())
    await screen.findByText('Finance payments')
    expect(window.location.pathname).toBe('/finance/payments')

    await act(() => shell.navigate({ to: '/settings/preferences' }))
    await screen.findByText('Shell preferences')
    await settle()
    expect(window.location.pathname).toBe('/settings/preferences')
  })

  it('does not run its own redirect for a shell path it happens to share', async () => {
    window.history.replaceState(null, '', '/finance/payments')
    const remote = financeRouter()
    const shell = shellRouter(remote)
    render(<RouterProvider router={shell} />)
    await screen.findByText('Finance payments')

    await act(() => shell.navigate({ to: '/dashboard' }))
    await screen.findByText('Shell dashboard')
    await settle()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('mounting on a path it does not own leaves the URL alone and renders nothing', async () => {
    window.history.replaceState(null, '', '/settings/preferences?view=topics')
    const remote = financeRouter()
    render(<RouterProvider router={remote} />)
    await settle()
    expect(`${window.location.pathname}${window.location.search}`).toBe('/settings/preferences?view=topics')
    expect(screen.queryByText('Finance trap')).toBeNull()
    expect(screen.queryByText('Finance not found')).toBeNull()
  })

  it('a remote that last loaded a shell path never flashes its 404 when it mounts again on its own path', async () => {
    window.history.replaceState(null, '', '/settings/preferences')
    const remote = financeRouter()
    const first = render(<RouterProvider router={remote} />)
    await settle()
    first.unmount()

    window.history.pushState(null, '', '/finance/payments')
    render(<RouterProvider router={remote} />)
    await screen.findByText('Finance payments')
    await settle()
    expect(notFoundRenders).toEqual([])
  })

  it('still routes, links and 404s inside its own basepath', async () => {
    window.history.replaceState(null, '', '/finance')
    const remote = financeRouter()
    render(<RouterProvider router={remote} />)
    const link = await screen.findByRole('link', { name: 'Payments link' })
    expect(link).toHaveAttribute('href', '/finance/payments')

    act(() => link.click())
    await screen.findByText('Finance payments')
    expect(window.location.pathname).toBe('/finance/payments')

    await act(() => remote.navigate({ to: '/no-such-page' }))
    await screen.findByText('Finance not found')
    expect(window.location.pathname).toBe('/finance/no-such-page')
  })
})
