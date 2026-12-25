/**
 * School Create Page
 *
 * Thin wrapper that renders the SchoolWizard at /settings/organization/schools/new.
 * Accepts an optional `leaId` search param to pre-select the district.
 */

import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { NoAccess } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useAuthStore } from '@/stores/auth.store'
import { SchoolWizard } from '@/components/settings/school-wizard'
import { edOrgKeys } from '@/hooks/useEducationOrgs'

export default function SchoolCreatePage() {
  const isAdmin = useAuthStore((state) => state.user?.globalRole === 'TenantAdmin')
  const { t } = useTranslation('errors')
  if (!isAdmin) return <NoAccess page={t('accessDenied.screens.schoolNew.page')} title={t('accessDenied.screens.schoolNew.title')} who={t('accessDenied.screens.schoolNew.who')} />
  return <NewSchool />
}

function NewSchool() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { leaId } = useSearch({ strict: false }) as { leaId?: string }

  const handleCancel = () => {
    navigate({ to: '/settings/organization' })
  }

  const handleSuccess = () => {
    queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
    navigate({ to: '/settings/organization' })
  }

  return (
    <SchoolWizard
      onCancel={handleCancel}
      onSuccess={handleSuccess}
      initialLeaId={leaId}
    />
  )
}
