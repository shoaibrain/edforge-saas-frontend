import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PushDevice from '../push-device'

const subscribe = vi.hoisted(() => vi.fn(async () => ({ subscribed: true })))
const getSubscription = vi.hoisted(() => vi.fn())
vi.mock('@edforge/api-client/hooks', () => ({ subscribePushDevice: subscribe }))
vi.mock('../push-device', async (actual) => ({
  ...(await actual<typeof PushDevice>()),
  pushSupported: () => true,
  pushManager: async () => ({ getSubscription }),
}))

import { pushOwner } from '../push-device'
import { renewPushSubscription } from '../push-renew'

const sub = { endpoint: 'https://push.test/device', getKey: () => new Uint8Array([1, 2]).buffer }

beforeEach(() => {
  vi.stubGlobal('Notification', { permission: 'granted' })
  getSubscription.mockResolvedValue(sub)
})
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('renewing a device on app open', () => {
  it('confirms the device its owner turned on, for that school and role', async () => {
    pushOwner.write('user-1:Parent:school-1')
    await renewPushSubscription('user-1')
    expect(subscribe).toHaveBeenCalledWith('school-1', { endpoint: sub.endpoint, keys: { p256dh: 'AQI=', auth: 'AQI=' } }, 'Parent')
  })

  it('sends nothing for a different person, or once it was turned off', async () => {
    pushOwner.write('user-1:Parent:school-1')
    await renewPushSubscription('user-2')
    pushOwner.clear()
    await renewPushSubscription('user-1')
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('never asks: nothing without permission or a subscription, and a failure stays quiet', async () => {
    pushOwner.write('user-1:Parent:school-1')
    vi.stubGlobal('Notification', { permission: 'default' })
    await renewPushSubscription('user-1')
    vi.stubGlobal('Notification', { permission: 'granted' })
    getSubscription.mockResolvedValueOnce(null)
    await renewPushSubscription('user-1')
    expect(subscribe).not.toHaveBeenCalled()
    subscribe.mockRejectedValueOnce(new Error('offline'))
    await expect(renewPushSubscription('user-1')).resolves.toBeUndefined()
  })
})
