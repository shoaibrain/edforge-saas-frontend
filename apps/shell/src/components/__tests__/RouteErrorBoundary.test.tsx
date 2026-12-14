/**
 * The router's error page (W1, S1-13): a stale chunk reloads once; any other
 * error renders a plain page with Reload and Go to Today, in en and ne, and
 * logs only the error's name, the route id and the build id.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { initI18n, i18n } from '@edforge/i18n'
import type * as ChunkErrors from '@/lib/chunk-error-handler'

const reload = vi.hoisted(() => vi.fn())
vi.mock('@/lib/chunk-error-handler', async (importOriginal) => {
  const real = await importOriginal<typeof ChunkErrors>()
  return { ...real, handleChunkLoadError: (err: unknown) => (real.isChunkLoadError(err) ? reload() : false) }
})

import { RouteErrorBoundary, routeErrorLog } from '../RouteErrorBoundary'

// What a page might throw: a message carrying a person's name and phone.
const PERSONAL = 'Could not save guardian Sita Gurung 9841000002'
let thrown: unknown = new Error(PERSONAL)

function renderThrowingRoute() {
  const root = createRootRoute({ component: () => <Outlet /> })
  const page = createRoute({
    getParentRoute: () => root,
    path: '/academics/students',
    component: () => {
      throw thrown
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/academics/students'] }),
    defaultErrorComponent: RouteErrorBoundary,
  })
  return render(<RouterProvider router={router} />)
}

let consoleError: ReturnType<typeof vi.spyOn>
const realLocation = window.location

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  reload.mockReset()
  thrown = new Error(PERSONAL)
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  Object.defineProperty(window, 'location', { configurable: true, value: { ...realLocation, assign: vi.fn(), reload: vi.fn() } })
})
afterEach(async () => {
  cleanup()
  consoleError.mockRestore()
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
  await i18n.changeLanguage('en')
})

describe('RouteErrorBoundary (S1-13)', () => {
  it('a throwing route renders the page with Reload and Go to Today', async () => {
    renderThrowingRoute()
    expect(await screen.findByRole('heading', { name: "This page didn't open" })).toBeInTheDocument()
    expect(screen.getByText('Reload to try again, or go to Today.')).toBeInTheDocument()
    expect(screen.queryByText(PERSONAL)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(window.location.reload).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Go to Today' }))
    expect(window.location.assign).toHaveBeenCalledWith('/home')
  })

  it('logs the error name, route id and build id, and no user data', async () => {
    thrown = Object.assign(new TypeError(PERSONAL), { config: { data: '{"phone":"9841000002"}' } })
    renderThrowingRoute()
    await screen.findByRole('heading', { name: "This page didn't open" })
    const ours = consoleError.mock.calls.filter((c) => c[0] === '[EdForge] route error')
    expect(ours.length).toBeGreaterThan(0)
    for (const call of ours) {
      expect(call[1]).toEqual({ name: 'TypeError', routeId: '/academics/students', build: 'dev' })
      expect(JSON.stringify(call)).not.toMatch(/Sita|Gurung|9841000002|phone/)
    }
  })

  it('names a thrown non-Error by its type only', () => {
    expect(routeErrorLog('Sita Gurung', '/x')).toEqual({ name: 'string', routeId: '/x', build: 'dev' })
    expect(routeErrorLog(new Error('x'), undefined)).toEqual({ name: 'Error', routeId: 'unknown', build: 'dev' })
  })

  it('says it in Nepali', async () => {
    await i18n.changeLanguage('ne')
    renderThrowingRoute()
    expect(await screen.findByRole('heading', { name: 'यो पृष्ठ खुलेन' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'आज पृष्ठमा जानुहोस्' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'रिलोड गर्नुहोस्' })).toBeInTheDocument()
  })

  it('reloads once for a stale chunk and says the new version is loading', async () => {
    reload.mockReturnValue(true)
    thrown = Object.assign(new Error('Loading chunk 412 failed.'), { name: 'ChunkLoadError' })
    renderThrowingRoute()
    expect(await screen.findByRole('status')).toHaveTextContent('EdForge was updated. Loading the new version…')
    expect(reload).toHaveBeenCalled()
  })

  it('offers Reload, in words, when a reload already happened moments ago', async () => {
    reload.mockReturnValue(false)
    thrown = Object.assign(new Error('Loading chunk 412 failed.'), { name: 'ChunkLoadError' })
    renderThrowingRoute()
    expect(await screen.findByRole('heading', { name: 'A new version of EdForge is ready' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.queryByText(/Loading chunk/)).not.toBeInTheDocument()
  })

  it('shows Ref: <requestId> with a copy button when the error carries requestId, and omits it otherwise', async () => {
    renderThrowingRoute()
    await screen.findByRole('heading', { name: "This page didn't open" })
    expect(screen.queryByText(/^Ref:/)).not.toBeInTheDocument()

    cleanup()
    thrown = Object.assign(new Error('API failed'), { response: { data: { requestId: 'req-route-77' } } })
    renderThrowingRoute()
    expect(await screen.findByText('Ref: req-route-77')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy reference' })).toBeInTheDocument()

    cleanup()
    await i18n.changeLanguage('ne')
    renderThrowingRoute()
    expect(await screen.findByText('सन्दर्भ: req-route-77')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'सन्दर्भ प्रतिलिपि गर्नुहोस्' })).toBeInTheDocument()
  })
})
