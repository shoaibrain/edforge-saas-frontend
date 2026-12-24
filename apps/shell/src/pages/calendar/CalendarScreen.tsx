/**
 * The calendar page with its one job in the phone and iPad dock (design 2.0.5):
 * the admin, whose dock has no Calendar, reads Today, Add an event, Search.
 * The form is the school year's, which writes the signed-in school only.
 */
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { useSchedulingAccess } from '../../lib/scheduling/access'
import type { CalendarSearch } from '../../lib/calendar/search'
import { useAppStore } from '../../stores/app.store'
import CalendarPage from './index'

export default function CalendarScreen() {
  const { t } = useTranslation('calendar')
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as CalendarSearch
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { canEditCalendar } = useSchedulingAccess(activeSchoolId)
  const writesHere = !!activeSchoolId && canEditCalendar && (!search.school || search.school === activeSchoolId)
  useDockPlace(
    writesHere
      ? {
          shape: 'list',
          kind: 'CalendarEvent',
          jobs: { [t('dockAdd')]: { onPress: () => void navigate({ to: '/academics/setup/year', search: { select: 'event:new' } }) } },
        }
      : null,
  )
  return <CalendarPage />
}
