/**
 * Rooms and departments (`/academics/setup/rooms`): the header's school's
 * departments and rooms. Moved from the school page's Structure tab (SS18).
 */
import { useTranslation } from '@edforge/i18n'
import { DepartmentsCard } from '@/components/settings/school/DepartmentsCard'
import { RoomsCard } from '@/components/settings/school/RoomsCard'
import { SchoolPageFrame, useSchoolPage } from '@/pages/settings/school/useSchoolPage'
import { useSetupBack } from '@/pages/settings/phone/shared'

export default function SchoolRoomsPage() {
  const { t } = useTranslation('settings')
  const { t: tNav } = useTranslation('nav')
  const page = useSchoolPage()
  const back = useSetupBack(tNav('module.academics'), '/academics')
  return (
    <SchoolPageFrame page={page} back={back} title={t('schoolPages.rooms.title')} lead={t('schoolPages.rooms.lead')}>
      {(_school, schoolId) => (
        <div key={schoolId} className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
          <RoomsCard schoolId={schoolId} />
          <DepartmentsCard schoolId={schoolId} />
        </div>
      )}
    </SchoolPageFrame>
  )
}
