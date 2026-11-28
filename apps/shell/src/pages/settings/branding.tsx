/**
 * Branding (/settings/branding): the school's document branding, the school
 * picked in the header (N5). Edited in place by people who can configure
 * branding there (admin, principal); read-only for anyone else who can view.
 */

import { useNavigate } from '@tanstack/react-router'
import { Button, InlineAlert } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { useSchoolBranding } from '@edforge/identity-services'
import { BrandingDisplay } from '../../components/branding/BrandingDisplay'
import { BrandingForm } from '../../components/branding/BrandingForm'
import { useActiveSchool } from '../../lib/shell-context'
import { SettingsFrame, SettingsSkeleton } from '../../components/settings/SettingsShared'

export function BrandingSettingsPage() {
  const { t } = useTranslation('branding')
  const { t: tS } = useTranslation('settings')
  const navigate = useNavigate()
  const { activeSchoolId, activeSchool } = useActiveSchool()
  const canView = usePermission('view', 'branding')
  const canConfigure = usePermission('configure', 'branding')

  // Gate the hook's school on canView, so a person who can't view never sends a request that would be refused.
  const { data, isLoading, isPending, error, refetch } = useSchoolBranding(canView ? activeSchoolId ?? undefined : undefined)

  if (!canView) {
    return (
      <SettingsFrame title={tS('brandingPage.title')} width="narrow">
        <InlineAlert variant="info" title={t('forbidden.title')}>
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t('forbidden.description')}
            <Button variant="outline" size="sm" onClick={() => void navigate({ to: '/settings' })}>
              {t('forbidden.action')}
            </Button>
          </span>
        </InlineAlert>
      </SettingsFrame>
    )
  }

  if (!activeSchoolId) {
    return (
      <SettingsFrame title={tS('brandingPage.title')} width="narrow">
        <InlineAlert variant="info">{t('noActiveSchool')}</InlineAlert>
      </SettingsFrame>
    )
  }

  return (
    <SettingsFrame title={tS('brandingPage.title')} lead={tS('brandingPage.lead', { name: activeSchool?.name ?? '' })}>
      {isLoading || isPending ? (
        <SettingsSkeleton rows={4} showHeader={false} />
      ) : error || !data ? (
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t('error.failedToLoad')}
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t('error.retry')}
            </Button>
          </span>
        </InlineAlert>
      ) : canConfigure ? (
        <BrandingForm schoolId={activeSchoolId} data={data} schoolName={activeSchool?.name} />
      ) : (
        <>
          <InlineAlert variant="info">{tS('brandingPage.readOnly')}</InlineAlert>
          <BrandingDisplay data={data} />
        </>
      )}
    </SettingsFrame>
  )
}

export default BrandingSettingsPage
