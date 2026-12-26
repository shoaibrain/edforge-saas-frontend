// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { lockScreenOf } from '../push'
import { startWorker, type WorkerScope } from '../worker'

const ORIGIN = 'https://app.edforge.test'

describe('the lock screen shows the title and nothing else', () => {
  it('drops the body and the link, which can name a child', () => {
    const screen = lockScreenOf(JSON.stringify({ title: 'On the bus', body: 'Aarav got on', tag: 'send-1', link: '/transport/x' }))
    expect(screen).toEqual({ title: 'On the bus', options: { tag: 'send-1', renotify: false, icon: '/icon-192.png' } })
  })
  it('a malformed or empty payload still shows a generic title', () => {
    expect(lockScreenOf('not json').title).toBe('EdForge')
    expect(lockScreenOf(undefined).title).toBe('EdForge')
  })
})

function scopeWith(clients: Array<{ url: string; focus?: () => Promise<unknown> }>) {
  const handlers: Record<string, (e: unknown) => void> = {}
  const showNotification = vi.fn(async () => undefined)
  const openWindow = vi.fn(async () => undefined)
  const scope = {
    location: { origin: ORIGIN },
    clients: { claim: vi.fn(), matchAll: vi.fn(async () => clients), openWindow },
    registration: { unregister: vi.fn(), showNotification },
    addEventListener: (type: string, fn: (e: unknown) => void) => {
      handlers[type] = fn
    },
  }
  startWorker(scope as unknown as WorkerScope, { build: 'b1' })
  const fire = async (type: string, extra: Record<string, unknown>) => {
    let waited: Promise<unknown> = Promise.resolve()
    handlers[type]!({ ...extra, waitUntil: (p: Promise<unknown>) => (waited = p) })
    await waited
  }
  return { fire, showNotification, openWindow }
}

describe('the worker', () => {
  it('shows a push as its title', async () => {
    const { fire, showNotification } = scopeWith([])
    await fire('push', { data: { text: () => JSON.stringify({ title: 'School closed today', body: 'secret' }) } })
    expect(showNotification).toHaveBeenCalledWith('School closed today', { icon: '/icon-192.png' })
  })
  it('a tap brings an open window forward', async () => {
    const focus = vi.fn(async () => undefined)
    const { fire, openWindow } = scopeWith([{ url: `${ORIGIN}/home`, focus }])
    await fire('notificationclick', { notification: { close: vi.fn() } })
    expect(focus).toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })
  it('opens the app when no window is open', async () => {
    const { fire, openWindow } = scopeWith([])
    await fire('notificationclick', { notification: { close: vi.fn() } })
    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/`)
  })
})
