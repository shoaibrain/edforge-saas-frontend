import { useCallback, useEffect, useRef, useState } from 'react'
import { readApiError, type RoleContext } from '@edforge/api-client'
import { subscribePushDevice, unsubscribePushDevice } from '@edforge/api-client/hooks'
import { pushManager, pushOwner, pushSupported } from '../../../lib/push-device'

/** `new`: never asked. `off`: allowed, but this device is not on the list. */
export type DeviceState = 'checking' | 'unsupported' | 'blocked' | 'new' | 'off' | 'on'
export type DeviceFailure = 'unavailable' | 'limit' | 'failed'

function keyBytes(base64: string): Uint8Array {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

const b64 = (buffer: ArrayBuffer | null) => (buffer ? btoa(String.fromCharCode(...new Uint8Array(buffer))) : '')

const deviceOf = (sub: PushSubscription) => ({ endpoint: sub.endpoint, keys: { p256dh: b64(sub.getKey('p256dh')), auth: b64(sub.getKey('auth')) } })

export function usePushDevice(schoolId: string, owner: string, role: RoleContext) {
  const [state, setState] = useState<DeviceState>('checking')
  const [failure, setFailure] = useState<DeviceFailure | null>(null)
  const [busy, setBusy] = useState(false)
  const renewed = useRef(false)

  const check = useCallback(async () => {
    try {
      if (!pushSupported()) return setState('unsupported')
      if (Notification.permission === 'denied') return setState('blocked')
      const manager = await pushManager()
      if (!manager) return setState('unsupported')
      const sub = await manager.getSubscription()
      if (sub && pushOwner.read() === owner) {
        setState('on')
        // The server forgets a device its browser has not confirmed in six months.
        if (!renewed.current) {
          renewed.current = true
          void subscribePushDevice(schoolId, deviceOf(sub), role).catch(() => undefined)
        }
        return
      }
      setState(Notification.permission === 'default' ? 'new' : 'off')
    } catch {
      setState('unsupported')
    }
  }, [schoolId, owner, role])

  useEffect(() => {
    void check()
  }, [check])

  const enable = useCallback(
    async (publicKey: string | undefined) => {
      if (busy) return
      setBusy(true)
      setFailure(null)
      try {
        const permission = await Notification.requestPermission()
        if (permission !== 'granted') return setState(permission === 'denied' ? 'blocked' : 'new')
        const manager = await pushManager()
        if (!manager || !publicKey) return setFailure('unavailable')
        // One browser holds one subscription, and it may be somebody else's.
        const old = await manager.getSubscription()
        if (old && pushOwner.read() !== owner) await old.unsubscribe()
        const sub = await manager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource })
        try {
          await subscribePushDevice(schoolId, deviceOf(sub), role)
        } catch (error) {
          await sub.unsubscribe().catch(() => false)
          return setFailure(readApiError(error).code === 'PUSH_SUBSCRIPTION_LIMIT' ? 'limit' : 'failed')
        }
        pushOwner.write(owner)
        renewed.current = true
        setState('on')
      } catch {
        setFailure('failed')
      } finally {
        setBusy(false)
      }
    },
    [schoolId, owner, role, busy],
  )

  const disable = useCallback(async () => {
    if (busy) return
    setBusy(true)
    setFailure(null)
    try {
      const sub = await (await pushManager())?.getSubscription()
      if (sub) {
        await unsubscribePushDevice(schoolId, sub.endpoint, role).catch(() => undefined)
        await sub.unsubscribe()
      }
      pushOwner.clear()
      setState('off')
    } catch {
      setFailure('failed')
    } finally {
      setBusy(false)
    }
  }, [schoolId, role, busy])

  return { state, failure, busy, enable, disable, check }
}
