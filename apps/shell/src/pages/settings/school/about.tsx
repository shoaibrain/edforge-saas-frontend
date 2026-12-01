/**
 * About the school (`/settings/school/about`): the school's own details — name,
 * codes, type, place and contact, and the school day — for the header's
 * school. Organization admins edit; others read (server rule). Phones get
 * the grouped rows and the School name sheet (`phone/PhoneSchoolAbout`, G4).
 */
import { useTranslation } from '@edforge/i18n'
import ConfigurationTab from '@/pages/settings/tabs/ConfigurationTab'
import { useShellLayout } from '@/hooks/useShellLayout'
import { SchoolPageFrame, useSchoolPage } from './useSchoolPage'
import { PhoneSchoolAbout } from '../phone/PhoneSchoolAbout'

export default function SchoolAboutPage() {
  const layout = useShellLayout()
  return layout === 'phone-portrait' || layout === 'phone-landscape' ? <PhoneSchoolAbout /> : <DesktopSchoolAbout />
}

function DesktopSchoolAbout() {
  const { t } = useTranslation('settings')
  const page = useSchoolPage()
  return (
    <SchoolPageFrame page={page} title={t('schoolPages.about.title')} lead={t('schoolPages.about.lead')}>
      {(school, schoolId) => <ConfigurationTab schoolId={schoolId} school={school} />}
    </SchoolPageFrame>
  )
}
