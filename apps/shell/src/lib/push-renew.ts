/**
 * The server forgets a device its browser has not confirmed in six months, so
 * opening the app confirms it again. It never asks for anything: only a device
 * the signed-in person turned on themselves, and has not turned off, is sent.
 */
import { useEffect } from 'react'
import type { RoleContext } from '@edforge/api-client'
import { subscribePushDevice } from '@edforge/api-client/hooks'
import { deviceOf, pushManager, pushOwner, pushSupported } from './push-device'

/** Never throws: a failure is tried again the next time the app opens. */
export async function renewPushSubscription(userId: string): Promise<void> {
  try {
    // Written when the device was turned on (`userId:role:schoolId`), removed when it is turned off.
    const [owner, role, schoolId] = pushOwner.read()?.split(':') ?? []
    if (owner !== userId || !schoolId || !pushSupported() || Notification.permission !== 'granted') return
    const sub = await (await pushManager())?.getSubscription()
    if (sub) await subscribePushDevice(schoolId, deviceOf(sub), role as RoleContext)
  } catch {
    // the settings page still says how this device stands
  }
}

export function useRenewPush(userId: string | undefined): void {
  useEffect(() => {
    if (userId) void renewPushSubscription(userId)
  }, [userId])
}
