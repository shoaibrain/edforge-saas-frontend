import { createMemoryHistory } from '@tanstack/react-router'
/**
 * S1-18: with a mocked navigator.serviceWorker — a waiting worker shows the
 * "New version available" toast; Reload posts SKIP_WAITING and reloads on
 * controllerchange; nothing ever reloads on its own; development builds do
 * not register.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toastFn = vi.fn()
vi.mock('sonner', () => ({ toast: (...a: unknown[]) => toastFn(...a) }))

import { initI18n, i18n } from '@edforge/i18n'
import { UPDATE_CHECK_MS, UPDATE_TOAST_ID, activateWaitingWorker, applyUpdate, registerServiceWorker, showUpdateToast } from '../register'

type Listener = () => void
function fakeWorker(state = 'installed') {
  const listeners: Record<string, Listener[]> = {}
  return {
    state,
    postMessage: vi.fn(),
    addEventListener: (t: string, fn: Listener) => (listeners[t] ??= []).push(fn),
    emit(t: string) {
      for (const fn of listeners[t] ?? []) fn()
    },
  }
}
function fakeContainer({ controller = true, waiting = null as ReturnType<typeof fakeWorker> | null } = {}) {
  const regListeners: Record<string, Listener[]> = {}
  const swListeners: Record<string, Array<{ fn: Listener; once?: boolean }>> = {}
  const reg = {
    waiting,
    installing: null as ReturnType<typeof fakeWorker> | null,
    addEventListener: (t: string, fn: Listener) => (regListeners[t] ??= []).push(fn),
    update: vi.fn(async () => undefined),
  }
  const container = {
    controller: controller ? ({} as ServiceWorker) : null,
    register: vi.fn(async () => reg),
    addEventListener: (t: string, fn: Listener, opts?: { once?: boolean }) => (swListeners[t] ??= []).push({ fn, once: opts?.once }),
    emit(t: string) {
      const ls = swListeners[t] ?? []
      swListeners[t] = ls.filter((l) => !l.once)
      for (const l of ls) l.fn()
    },
    emitReg(t: string) {
      for (const fn of regListeners[t] ?? []) fn()
    },
    reg,
  }
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container })
  return container
}

const reload = vi.fn()
beforeEach(async () => {
  await initI18n().changeLanguage('en')
  toastFn.mockReset()
  reload.mockReset()
})
afterEach(async () => {
  Reflect.deleteProperty(navigator, 'serviceWorker')
  await i18n.changeLanguage('en')
})

describe('registerServiceWorker (S1-18)', () => {
  it('does not register outside production builds', async () => {
    const sw = fakeContainer()
    expect(await registerServiceWorker({ enabled: false })).toBeNull()
    expect(sw.register).not.toHaveBeenCalled()
  })

  it('looks for a release when the app is reopened, at most hourly', async () => {
    vi.useFakeTimers()
    const sw = fakeContainer()
    await registerServiceWorker({ enabled: true, onUpdate: vi.fn() })
    const reopen = () => document.dispatchEvent(new Event('visibilitychange'))
    reopen()
    expect(sw.reg.update).not.toHaveBeenCalled()
    vi.advanceTimersByTime(UPDATE_CHECK_MS)
    reopen()
    reopen()
    expect(sw.reg.update).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('registers /sw.js for the whole site', async () => {
    const sw = fakeContainer()
    await registerServiceWorker({ enabled: true, onUpdate: vi.fn() })
    expect(sw.register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
  })

  it('a worker already waiting → the update toast', async () => {
    fakeContainer({ waiting: fakeWorker() })
    const onUpdate = vi.fn()
    await registerServiceWorker({ enabled: true, onUpdate })
    expect(onUpdate).toHaveBeenCalledTimes(1)
  })

  it('a new worker that finishes installing under an old one → the update toast; the first install is not an update', async () => {
    const sw = fakeContainer()
    const onUpdate = vi.fn()
    await registerServiceWorker({ enabled: true, onUpdate })
    const next = fakeWorker('installing')
    sw.reg.installing = next
    sw.emitReg('updatefound')
    next.state = 'installed'
    next.emit('statechange')
    expect(onUpdate).toHaveBeenCalledTimes(1)

    const first = fakeContainer({ controller: false })
    const onFirst = vi.fn()
    await registerServiceWorker({ enabled: true, onUpdate: onFirst })
    const w = fakeWorker('installing')
    first.reg.installing = w
    first.emitReg('updatefound')
    w.state = 'installed'
    w.emit('statechange')
    expect(onFirst).not.toHaveBeenCalled()
  })

  it('Reload posts SKIP_WAITING and reloads only on controllerchange; nothing reloads on its own', async () => {
    const waiting = fakeWorker()
    const sw = fakeContainer({ waiting })
    await registerServiceWorker({ enabled: true, onUpdate: vi.fn() })
    expect(reload).not.toHaveBeenCalled()
    // The first install's claim also changes the controller: no reload unless asked.
    sw.emit('controllerchange')
    expect(reload).not.toHaveBeenCalled()

    expect(applyUpdate(reload)).toBe(true)
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(reload).not.toHaveBeenCalled()
    sw.emit('controllerchange')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('the toast is non-blocking, stays until acted on, and its Reload applies the update (en + ne)', async () => {
    const waiting = fakeWorker()
    fakeContainer({ waiting })
    await registerServiceWorker({ enabled: true, onUpdate: vi.fn() })
    showUpdateToast()
    const [message, opts] = toastFn.mock.calls[0] as [string, { id: string; duration: number; action: { label: string; onClick: () => void } }]
    expect(message).toBe('New version available')
    expect(opts).toMatchObject({ id: UPDATE_TOAST_ID, duration: Infinity, action: { label: 'Reload' } })
    opts.action.onClick()
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })

    await i18n.changeLanguage('ne')
    showUpdateToast()
    expect(toastFn.mock.calls[1]![0]).toBe('नयाँ संस्करण उपलब्ध छ')
    expect((toastFn.mock.calls[1]![1] as { action: { label: string } }).action.label).toBe('रिलोड गर्नुहोस्')
  })

  it('a stale-chunk reload hands over to a waiting worker first', async () => {
    const waiting = fakeWorker()
    fakeContainer({ waiting })
    await registerServiceWorker({ enabled: true, onUpdate: vi.fn() })
    expect(activateWaitingWorker()).toBe(true)
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
  })
})

describe('a tapped notification in an open window', () => {
  async function listen(history = createMemoryHistory({ initialEntries: ['/home'] })) {
    fakeContainer()
    let onMessage: ((e: { data: unknown }) => void) | undefined
    Object.assign(navigator.serviceWorker, { addEventListener: (t: string, fn: (e: { data: unknown }) => void) => { if (t === 'message') onMessage = fn } })
    await registerServiceWorker({ enabled: true, onOpenNotice: (path) => history.push(path) })
    return { history, tap: (url: string) => onMessage?.({ data: { type: 'OPEN_NOTICE', url } }) }
  }

  it('goes to Messages through the router, and nowhere else', async () => {
    const { history, tap } = await listen()
    tap('/finance/payments')
    expect(history.location.pathname).toBe('/home')
    tap('/messages?c=1')
    expect(history.location.href).toBe('/messages?c=1')
  })

  it('asks the unsaved-work guard first, and stays when it says so', async () => {
    const { history, tap } = await listen()
    const guard = vi.fn(async () => true)
    history.block({ blockerFn: guard })
    tap('/messages')
    await vi.waitFor(() => expect(guard).toHaveBeenCalled())
    await new Promise((done) => setTimeout(done, 0))
    expect(history.location.pathname).toBe('/home')
  })
})
