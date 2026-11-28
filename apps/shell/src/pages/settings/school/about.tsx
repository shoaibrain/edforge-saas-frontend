/**
 * About the school (`/settings/school/about`): the school's own details — name,
 * codes, type, place and contact, and the school day — for the header's
 * school. Organization admins edit; others read (server rule).
 */
import { useTranslation } from '@edforge/i18n'
import ConfigurationTab from '@/pages/settings/tabs/ConfigurationTab'
import { SchoolPageFrame, useSchoolPage } from './useSchoolPage'

export default function SchoolAboutPage() {
  const { t } = useTranslation('settings')
  const page = useSchoolPage()
  return (
    <SchoolPageFrame page={page} title={t('schoolPages.about.title')} lead={t('schoolPages.about.lead')}>
      {(school, schoolId) => <ConfigurationTab schoolId={schoolId} school={school} />}
    </SchoolPageFrame>
  )
}
