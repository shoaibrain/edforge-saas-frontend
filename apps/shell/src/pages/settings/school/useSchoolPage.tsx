/**
 * Every "This school" page (SS14) works on the school picked in the header
 * switcher. This hook reads it, loads its record (the same `['school', id]`
 * cache the rest of Settings uses) and says who may change it: organization
 * admins edit; everyone else who may view the school's settings reads; anyone
 * else gets a no-access state, whatever the URL.
 *
 * The school list the shell loads at sign-in (`GET /schools`) carries each
 * school's full record (the server maps both reads with one DTO), so the
 * record starts from that cache entry and is read again only once stale or
 * after a change: the page makes no request the switcher already made.
 */
import type { ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { InlineAlert, type MobilePageBack } from '@edforge/ui'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { useActiveSchool } from '@/lib/shell-context'
import { useAuthStore } from '@/stores/auth.store'
import { SettingsFrame, SettingsFrameSkeleton } from '@/components/settings/SettingsShared'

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
  const tenantId = useAuthStore((s) => s.user?.tenantId)
  const queryClient = useQueryClient()
  const canView = usePermission('view', 'settings:school', activeSchoolId ?? undefined)
  const query = useQuery({
    queryKey: ['school', activeSchoolId],
    queryFn: () => tenantService.getSchool(activeSchoolId!),
    enabled: !!activeSchoolId && canView,
    staleTime: 5 * 60 * 1000,
    initialData: () => queryClient.getQueryData<SchoolRecord[]>(['schools', tenantId])?.find((s) => s.id === activeSchoolId),
    initialDataUpdatedAt: () => queryClient.getQueryState(['schools', tenantId])?.dataUpdatedAt,
  })
  return { schoolId: activeSchoolId ?? null, school: query.data, isLoading: query.isLoading, error: query.error, isAdmin, canView }
}

/**
 * The shared frame for a school page: no school picked, loading, or a school
 * that can't be read each get their own state; otherwise the page renders.
 * `back` makes it a pushed screen on a phone (SettingsFrame).
 */
export function SchoolPageFrame({
  page,
  title,
  lead,
  back,
  children,
}: {
  page: SchoolPage
  title: string
  lead?: ReactNode
  back?: MobilePageBack
  children: (school: SchoolRecord, schoolId: string) => ReactNode
}) {
  const { t } = useTranslation('settings')
  if (!page.schoolId) {
    return (
      <SettingsFrame title={title} width="narrow" back={back}>
        <InlineAlert variant="info">{t('schoolPages.noSchool')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (!page.canView) {
    return (
      <SettingsFrame title={title} width="narrow" back={back}>
        <InlineAlert variant="info">{t('schoolPages.noAccess')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (page.isLoading) return <SettingsFrameSkeleton title={title} back={back} />
  if (page.error || !page.school) {
    return (
      <SettingsFrame title={title} width="narrow" back={back}>
        <InlineAlert variant="warning">{t('schoolPages.notFound')}</InlineAlert>
      </SettingsFrame>
    )
  }
  return (
    <SettingsFrame title={title} lead={lead} back={back}>
      {children(page.school, page.schoolId)}
    </SettingsFrame>
  )
}
