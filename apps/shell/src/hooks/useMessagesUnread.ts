/**
 * The Messages place's unread count: the school's unread notes for a family
 * (acadSystemMessages), the unread conversations for staff (acadConversations).
 * One small read, shared by the dock, the sidebar and Today under one key, and
 * only made while the school's switch is on, so a school without messages pays
 * nothing. Reading a note or a thread refreshes it.
 */
import { useQuery } from '@tanstack/react-query'
import { useCachedSwitches } from './useCachedSwitches'
import { listConversations, listSystemNotes } from '@edforge/api-client/school-life'
import { useAppStore } from '../stores/app.store'
import { useAuthStore } from '../stores/auth.store'
import { portalPersona } from '../lib/phone-persona'

export const UNREAD_KEY = ['messages', 'unread'] as const

export function useMessagesUnread(): number {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const user = useAuthStore((s) => s.user)
  const isOn = useCachedSwitches()
  const portal = portalPersona(user, schoolId)
  const family = portal !== null
  const on = !!user && !!schoolId && (family ? isOn('acadSystemMessages') : isOn('acadConversations'))
  const role = portal === 'parent' ? 'Parent' : portal === 'student' ? 'Student' : 'Staff'
  const { data } = useQuery({
    queryKey: [...UNREAD_KEY, schoolId, role],
    queryFn: async () =>
      family ? (await listSystemNotes(schoolId!, undefined, role)).items.filter((n) => !n.readAt).length : (await listConversations(schoolId!)).items.reduce((n, c) => n + c.unread, 0),
    enabled: on,
    staleTime: 60_000,
    refetchInterval: () => (typeof document === 'undefined' || document.visibilityState === 'visible' ? 60_000 : false),
    retry: false,
  })
  return data ?? 0
}
