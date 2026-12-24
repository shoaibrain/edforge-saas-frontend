/**
 * The calendar page with its one job in the phone and iPad dock (design 2.0.5):
 * the admin, whose dock has no Calendar, reads Today, Add an event, Search.
 * The job opens "New event" over the calendar, for the signed-in school only.
 */
import { useState } from 'react'
import { useSearch } from '@tanstack/react-router'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { useSchedulingAccess } from '../../lib/scheduling/access'
import type { CalendarSearch } from '../../lib/calendar/search'
import { useAppStore } from '../../stores/app.store'
import CalendarPage from './index'
import { NewEventSheet } from './NewEventSheet'

export default function CalendarScreen() {
  const { t } = useTranslation('calendar')
  const search = useSearch({ strict: false }) as CalendarSearch
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { canEditCalendar } = useSchedulingAccess(activeSchoolId)
  const writesHere = !!activeSchoolId && canEditCalendar && (!search.school || search.school === activeSchoolId)
  const [adding, setAdding] = useState(false)
  useDockPlace(
    writesHere
      ? {
          shape: 'list',
          kind: 'CalendarEvent',
          jobs: { [t('dockAdd')]: { onPress: () => setAdding(true) } },
        }
      : null,
  )
  return (
    <>
      <CalendarPage onAddEvent={writesHere ? () => setAdding(true) : undefined} />
      {adding && writesHere && <NewEventSheet schoolId={activeSchoolId} onClose={() => setAdding(false)} />}
    </>
  )
}
