/**
 * The organization's archived schools (#1628 R4B-8): out of the switcher and
 * every list, so this is where an organization admin finds one to restore.
 * Drawn only when there is one; a failed read draws nothing rather than
 * claiming there are none.
 */
import { Link, useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { GroupedList, ListRow, StatusBadge } from '@edforge/ui'
import { tenantService } from '@/services/tenant.service'
import { SettingsCard } from '@/components/settings/SettingsShared'

export const archivedSchoolsKey = (tenantId: string) => ['schools', 'archived', tenantId] as const

export function useArchivedSchools(tenantId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: archivedSchoolsKey(tenantId ?? ''),
    queryFn: () => tenantService.getArchivedSchools(tenantId!),
    enabled: enabled && !!tenantId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

export function ArchivedSchools({ tenantId, enabled, phone = false }: { tenantId: string | undefined; enabled: boolean; phone?: boolean }) {
  const { t } = useTranslation('settings')
  const archived = useArchivedSchools(tenantId, enabled)
  const schools = archived.data ?? []
  if (schools.length === 0) return null
  const badge = <StatusBadge tone="neutral" size="sm">{t('organization.page.statuses.archived')}</StatusBadge>
  if (phone) return <PhoneArchived schools={schools} badge={badge} />
  return (
    <SettingsCard title={t('organization.page.archived.title')} description={t('organization.page.archived.sub')}>
      <ul className="m-0 flex list-none flex-col divide-y divide-[rgb(var(--border-secondary))] p-0">
        {schools.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="flex items-center gap-2 font-semibold text-[rgb(var(--text-primary))]">
              {s.name} {badge}
            </span>
            <Link
              to="/settings/organization/schools/$schoolId"
              params={{ schoolId: s.id }}
              search={{ tab: undefined }}
              className="text-sm font-semibold text-[rgb(var(--tint-ink))] no-underline hover:underline"
              aria-label={`${t('organization.page.archived.open')} ${s.name}`}
            >
              {t('organization.page.archived.open')}
            </Link>
          </li>
        ))}
      </ul>
    </SettingsCard>
  )
}

function PhoneArchived({ schools, badge }: { schools: ReadonlyArray<{ id: string; name: string }>; badge: ReactNode }) {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  return (
    <GroupedList header={t('organization.page.archived.title')} footer={t('organization.page.archived.sub')}>
      {schools.map((s) => (
        <ListRow key={s.id} title={s.name} value={badge} onPress={() => void navigate({ to: '/settings/organization/schools/$schoolId', params: { schoolId: s.id }, search: { tab: undefined } })} />
      ))}
    </GroupedList>
  )
}
