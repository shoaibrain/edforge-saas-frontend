import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import { useTranslation } from '@edforge/i18n'
import { Avatar, isPresenceOnline, type PresenceSummaryItem } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useAuthStore } from '@/stores/auth.store'
import { useUsers } from '@/hooks/useUsers'
import { COUNT_PARAMS, personName } from '@/lib/users-access'

export interface AroundTheSchoolColleague {
  userId: string
  name: string
  avatarUrl?: string | null
  lastSeenAt?: string
}

export interface AroundTheSchoolProps {
  /** Optional override for tests or parent-provided data. */
  colleagues?: readonly AroundTheSchoolColleague[]
}

const MAX_AVATARS = 6

export function AroundTheSchool({ colleagues: override }: AroundTheSchoolProps) {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const isParentOrStudent =
    (user?.globalRole as string) === 'Parent' ||
    (user?.globalRole as string) === 'Student' ||
    Object.values(user?.assignments ?? {}).some((r) => r === 'Parent' || r === 'Student')
  const isStaffOrAdmin = !!user && !isParentOrStudent

  const summary = useQuery({
    queryKey: ['users', 'presence', 'summary'],
    queryFn: async () => {
      try {
        return await apiGet<{ items: PresenceSummaryItem[] }>('/users/summary', { view: 'presence' })
      } catch {
        return { items: [] }
      }
    },
    enabled: !override && isStaffOrAdmin,
    staleTime: 30 * 1000,
    retry: false,
  })
  const users = useUsers(COUNT_PARAMS, !override && isStaffOrAdmin)

  const onlineColleagues = useMemo(() => {
    if (override) {
      return override.filter((c) => c.userId !== user?.id && (!c.lastSeenAt || isPresenceOnline(c.lastSeenAt)))
    }
    const items = summary.data?.items ?? []
    const onlineIds = new Set(items.filter((i) => i.userId !== user?.id && isPresenceOnline(i.lastSeenAt)).map((i) => i.userId))
    if (onlineIds.size === 0) return []
    const allUsers = (users.data?.pages ?? []).flatMap((p) => p.items)
    const byId = new Map(allUsers.map((u) => [u.userId, u]))
    return [...onlineIds].map((id) => {
      const u = byId.get(id)
      return {
        userId: id,
        name: u ? personName(u) : '',
        avatarUrl: u?.avatarUrl,
      }
    })
  }, [override, summary.data, users.data, user?.id])

  if (!isStaffOrAdmin || onlineColleagues.length === 0) return null

  const shown = onlineColleagues.slice(0, MAX_AVATARS)
  return (
    <div
      role="status"
      aria-label={t('preferences.page.todayPresence.aroundSchool', { count: onlineColleagues.length })}
      className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] px-4 py-2.5"
    >
      <div className="flex -space-x-2">
        {shown.map((c) => (
          <Avatar
            key={c.userId}
            name={c.name || '?'}
            src={personPicture('user', c.userId, c.avatarUrl)}
            size="sm"
            className="ring-2 ring-[rgb(var(--background-secondary))]"
          />
        ))}
      </div>
      <span className="text-sm text-[rgb(var(--text-secondary))]">
        {t('preferences.page.todayPresence.aroundSchool', { count: onlineColleagues.length })}
      </span>
    </div>
  )
}
