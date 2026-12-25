// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { lockScreenOf, tapTarget } from '../push'
import { startWorker, type WorkerScope } from '../worker'

const ORIGIN = 'https://app.edforge.test'
const ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'

describe('the lock screen shows the title and nothing else', () => {
  it('drops the body, which can name a child', () => {
    const screen = lockScreenOf(
      JSON.stringify({ title: 'On the bus', body: 'Aarav got on at Gajuri bazaar', category: 'transport', tag: 'send-1', link: '/transport/students/x/bus' }),
    )
    expect(screen.title).toBe('On the bus')
    expect(JSON.stringify(screen)).not.toContain('Aarav')
    expect(screen.options).toEqual({ tag: 'send-1', renotify: false, icon: '/icon-192.png', data: { url: '/messages' } })
  })
  it('a malformed or empty payload still shows a generic title', () => {
    expect(lockScreenOf('not json').title).toBe('EdForge')
    expect(lockScreenOf(undefined).title).toBe('EdForge')
    expect(lockScreenOf('{"title":42}').title).toBe('EdForge')
  })
  it('cuts a very long title', () => {
    expect(lockScreenOf(JSON.stringify({ title: 'x'.repeat(500) })).title).toHaveLength(120)
  })
})

describe('a tap opens a screen that exists', () => {
  it('a conversation opens on Messages (either server path); everything else opens Messages', () => {
    expect(tapTarget(`/messages/${ID}`)).toBe(`/messages?c=${ID}`)
    expect(tapTarget(`/messages/conversations/${ID}?x=1`)).toBe(`/messages?c=${ID}`)
    expect(tapTarget('/incidents/abc?studentId=x')).toBe('/messages')
    expect(tapTarget('https://evil.test/')).toBe('/messages')
    expect(tapTarget(undefined)).toBe('/messages')
  })
})

function scopeWith(clients: Array<{ url: string; postMessage?: (m: unknown) => void; focus?: () => Promise<unknown> }>) {
  const handlers: Record<string, (e: unknown) => void> = {}
  const showNotification = vi.fn(async () => undefined)
  const openWindow = vi.fn(async () => undefined)
  const scope = {
    location: { origin: ORIGIN },
    caches: {} as CacheStorage,
    fetch: vi.fn(),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(), matchAll: vi.fn(async () => clients), openWindow },
    registration: { unregister: vi.fn(), showNotification },
    addEventListener: (t: string, fn: (e: unknown) => void) => {
      handlers[t] = fn
    },
  }
  startWorker(scope as unknown as WorkerScope, { build: 'b1' })
  const fire = async (type: string, extra: Record<string, unknown>) => {
    let waited: Promise<unknown> = Promise.resolve()
    handlers[type]({ ...extra, waitUntil: (p: Promise<unknown>) => (waited = p) })
    await waited
  }
  return { fire, showNotification, openWindow }
}

describe('the worker', () => {
  it('shows a push as its title', async () => {
    const { fire, showNotification } = scopeWith([])
    await fire('push', { data: { text: () => JSON.stringify({ title: 'Second term exams begin Friday', body: 'secret' }) } })
    expect(showNotification).toHaveBeenCalledWith('Second term exams begin Friday', { icon: '/icon-192.png', data: { url: '/messages' } })
  })
  it('a tap asks an open window to go there, and never reloads it', async () => {
    const postMessage = vi.fn()
    const focus = vi.fn(async () => undefined)
    const close = vi.fn()
    const open = scopeWith([{ url: `${ORIGIN}/home`, postMessage, focus }])
    await open.fire('notificationclick', { notification: { close, data: { url: `/messages?c=${ID}` } } })
    expect(close).toHaveBeenCalled()
    expect(focus).toHaveBeenCalled()
    expect(postMessage).toHaveBeenCalledWith({ type: 'OPEN_NOTICE', url: `/messages?c=${ID}` })
    expect(open.openWindow).not.toHaveBeenCalled()
  })
  it('opens the app when no window is open', async () => {
    const none = scopeWith([])
    await none.fire('notificationclick', { notification: { close: vi.fn(), data: null } })
    expect(none.openWindow).toHaveBeenCalledWith(`${ORIGIN}/messages`)
  })
})
