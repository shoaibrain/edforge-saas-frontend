import { describe, expect, it, vi } from 'vitest'

const signOut = vi.fn()
vi.mock('aws-amplify/auth', () => ({ signOut: (...args: unknown[]) => signOut(...args) }))

import { logout } from './service'

describe('logout', () => {
  it('signs this device out only, not every device', async () => {
    signOut.mockResolvedValue(undefined)
    await logout()
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(signOut.mock.calls[0][0]?.global).not.toBe(true)
  })
})
