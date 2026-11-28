/**
 * School year (`/settings/school/year`, SS17): the header's school's years,
 * terms, holidays and school day, one step at a time. The step is kept in the
 * URL (`?step=dates|terms|holidays|day`).
 */
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { SchoolPageFrame, useSchoolPage } from '../useSchoolPage'
import { SchoolYearSetup } from './SchoolYearSetup'

export default function SchoolYearPage() {
  const { t } = useTranslation('settings')
  const page = useSchoolPage()
  const search = useSearch({ strict: false }) as { step?: string }
  const navigate = useNavigate()
  return (
    <SchoolPageFrame page={page} title={t('schoolYearPage.title')} lead={t('schoolYearPage.lead')}>
      {(school, schoolId) => (
        <SchoolYearSetup
          key={schoolId}
          schoolId={schoolId}
          school={school}
          isAdmin={page.isAdmin}
          step={search.step}
          onStepChange={(step) => void navigate({ to: '/settings/school/year', search: { step } as never, replace: true })}
        />
      )}
    </SchoolPageFrame>
  )
}
