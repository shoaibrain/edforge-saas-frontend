/**
 * `/schools` (#717 plan A2 T2, T2b). On phones: the Schools hub for an
 * organization admin with two or more schools, Your school with one. Tablet
 * and desktop keep Settings › Organization, so `/schools` goes there. Anyone
 * who is not an organization admin goes back to Today.
 */
import { Navigate } from '@tanstack/react-router'
import { MobilePageFrame } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useShellLayout } from '../hooks/useShellLayout'
import { useSchoolChoices } from '../hooks/useSchoolChoices'
import { SchoolsHub } from '../components/schools/phone/SchoolsHub'
import { OneSchool } from '../components/schools/phone/OneSchool'

function PhoneSchools() {
  const { t } = useTranslation('nav')
  const { schools, activeSchool, isTenantAdmin, isLoading } = useSchoolChoices()
  if (!isTenantAdmin) return <Navigate to="/home" replace />
  if (isLoading) return <MobilePageFrame chrome="root" title={t('phoneTabs.schools')} state="loading">{null}</MobilePageFrame>
  if (schools.length >= 2) return <SchoolsHub />
  const school = activeSchool ?? schools[0]
  if (!school) return <Navigate to="/settings/organization" replace />
  return <OneSchool school={school} />
}

export default function SchoolsPage() {
  const layout = useShellLayout()
  const isPhone = layout === 'phone-portrait' || layout === 'phone-landscape'
  return isPhone ? <PhoneSchools /> : <Navigate to="/settings/organization" replace />
}
