/**
 * Every "This school" page (SS14) works on the school picked in the header
 * switcher. This hook reads it, loads its record (the same `['school', id]`
 * cache the rest of Settings uses) and says who may change it: organization
 * admins edit; everyone else who may view the school's settings reads; anyone
 * else gets a no-access state, whatever the URL.
 */
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { InlineAlert } from '@edforge/ui'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { useActiveSchool } from '@/lib/shell-context'
import { useAuthStore } from '@/stores/auth.store'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'

export interface SchoolPage {
  schoolId: string | null
  school: SchoolRecord | undefined
  isLoading: boolean
  error: unknown
  /** Organization admins change a school's setup (server rule); others read. */
  isAdmin: boolean
  /** May open this school's settings at all (`view settings:school`). */
  canView: boolean
}

export function useSchoolPage(): SchoolPage {
  const { activeSchoolId } = useActiveSchool()
  const isAdmin = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin')
  const canView = usePermission('view', 'settings:school', activeSchoolId ?? undefined)
  const query = useQuery({
    queryKey: ['school', activeSchoolId],
    queryFn: () => tenantService.getSchool(activeSchoolId!),
    enabled: !!activeSchoolId && canView,
    staleTime: 5 * 60 * 1000,
  })
  return { schoolId: activeSchoolId ?? null, school: query.data, isLoading: query.isLoading, error: query.error, isAdmin, canView }
}

/**
 * The shared frame for a school page: no school picked, loading, or a school
 * that can't be read each get their own state; otherwise the page renders.
 */
export function SchoolPageFrame({
  page,
  title,
  lead,
  children,
}: {
  page: SchoolPage
  title: string
  lead?: ReactNode
  children: (school: SchoolRecord, schoolId: string) => ReactNode
}) {
  const { t } = useTranslation('settings')
  if (!page.schoolId) {
    return (
      <SettingsFrame title={title} width="narrow">
        <InlineAlert variant="info">{t('schoolPages.noSchool')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (!page.canView) {
    return (
      <SettingsFrame title={title} width="narrow">
        <InlineAlert variant="info">{t('schoolPages.noAccess')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (page.isLoading) return <SettingsSkeleton rows={5} className="mx-auto max-w-6xl px-7 py-6" />
  if (page.error || !page.school) {
    return (
      <SettingsFrame title={title} width="narrow">
        <InlineAlert variant="warning">{t('schoolPages.notFound')}</InlineAlert>
      </SettingsFrame>
    )
  }
  return (
    <SettingsFrame title={title} lead={lead}>
      {children(page.school, page.schoolId)}
    </SettingsFrame>
  )
}
