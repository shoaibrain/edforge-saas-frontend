/**
 * The family's way in to a child's leave from Today: one row, only while the
 * school's acadStudentLeave switch is on.
 */
import { CalendarDays } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useFeature } from '@edforge/api-client/features'
import { GroupedList, ListRow } from '@edforge/ui'

export function LeaveTodayRow({ childFirstName }: { childFirstName: string }) {
  const { t } = useTranslation('portal')
  const on = useFeature('acadStudentLeave')
  if (!on) return null
  return (
    <GroupedList aria-label={t('leave.pageTitle', { name: childFirstName })}>
      <ListRow icon={CalendarDays} title={t('leave.todayRow', { name: childFirstName })} subtitle={t('leave.todayRowSub')} href="/parent-portal/leave" />
    </GroupedList>
  )
}
