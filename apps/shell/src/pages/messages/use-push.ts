/**
 * This browser's side of web push: whether it can, whether the person has
 * blocked it, and turning it on or off for this device. The school's key and
 * the device list live on the server (max 5 per person).
 */
import { useCallback, useEffect, useState } from 'react'
import { readApiError, type RoleContext } from '@edforge/api-client'
import { getPushKey, subscribePush, unsubscribePush } from '@edforge/api-client/school-life'

export type DeviceState = 'checking' | 'unsupported' | 'blocked' | 'off' | 'on'
export type EnableFailure = 'blocked' | 'unavailable' | 'limit' | 'failed'

const supported = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window

const registration = () => navigator.serviceWorker.getRegistration()

function keyBytes(base64: string): Uint8Array {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

const b64 = (buf: ArrayBuffer | null) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))) : '')

export function usePushDevice(schoolId: string | null, role: RoleContext) {
  const [state, setState] = useState<DeviceState>('checking')
  const [failure, setFailure] = useState<EnableFailure | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    const read = async () => {
      if (!supported()) return 'unsupported'
      if (Notification.permission === 'denied') return 'blocked'
      const reg = await registration()
      if (!reg) return 'unsupported'
      return (await reg.pushManager.getSubscription()) ? 'on' : 'off'
    }
    read()
      .then((s) => live && setState(s))
      .catch(() => live && setState('unsupported'))
    return () => {
      live = false
    }
  }, [])

  const enable = useCallback(async () => {
    if (!schoolId || busy) return
    setBusy(true)
    setFailure(null)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState('blocked')
        return
      }
      const reg = await registration()
      if (!reg) return setFailure('unavailable')
      let key: string
      try {
        key = (await getPushKey()).publicKey
      } catch {
        return setFailure('unavailable')
      }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource })
      try {
        await subscribePush(schoolId, sub.endpoint, { p256dh: b64(sub.getKey('p256dh')), auth: b64(sub.getKey('auth')) }, role)
      } catch (error) {
        await sub.unsubscribe().catch(() => false)
        const info = readApiError(error)
        return setFailure(info.status === 409 || info.status === 422 || (info.code?.includes('LIMIT') ?? false) ? 'limit' : 'failed')
      }
      setState('on')
    } catch {
      setFailure('failed')
    } finally {
      setBusy(false)
    }
  }, [schoolId, role, busy])

  const disable = useCallback(async () => {
    if (!schoolId || busy) return
    setBusy(true)
    setFailure(null)
    try {
      const sub = await (await registration())?.pushManager.getSubscription()
      if (sub) {
        await unsubscribePush(schoolId, sub.endpoint, role).catch(() => undefined)
        await sub.unsubscribe()
      }
      setState('off')
    } catch {
      setFailure('failed')
    } finally {
      setBusy(false)
    }
  }, [schoolId, role, busy])

  return { state, failure, busy, enable, disable }
}
