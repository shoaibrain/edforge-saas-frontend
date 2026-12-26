/** The server's device-notification routes. They answer 404 until the school's switch is on. */
import { apiGet, apiPost, apiPut, type RoleContext } from '@edforge/api-client'

export interface MessagePrefs {
  push: boolean
  quietHours: { start: string; end: string } | null
  mutedCategories: string[]
}

export interface PushDeviceKeys {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

const as = (role?: RoleContext) => (role ? { meta: { roleContext: role } } : undefined)

export const readMessagePrefs = (schoolId: string, role: RoleContext) => apiGet<MessagePrefs>('/messages/preferences', { schoolId }, as(role))

export const saveMessagePrefs = (schoolId: string, prefs: MessagePrefs, role: RoleContext) =>
  apiPut<MessagePrefs>(`/messages/preferences?schoolId=${encodeURIComponent(schoolId)}`, prefs, as(role))

export const readPushKey = () => apiGet<{ publicKey: string }>('/messages/push/key')

export const subscribePushDevice = (schoolId: string, device: PushDeviceKeys, role?: RoleContext) =>
  apiPost<{ subscribed: true }>('/messages/push/subscriptions', { schoolId, ...device }, as(role))

export const unsubscribePushDevice = (schoolId: string, endpoint: string, role?: RoleContext) =>
  apiPost<{ unsubscribed: true }>('/messages/push/unsubscribe', { schoolId, endpoint }, as(role))
