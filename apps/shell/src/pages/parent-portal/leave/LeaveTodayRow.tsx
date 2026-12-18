/**
 * The family's way in to a child's leave from Today: one row per child, only
 * while the school's acadStudentLeave switch is on. Opening a row makes that
 * child the active one, since the leave page reads the active child.
 */
import { CalendarDays } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useFeature } from '@edforge/api-client/features'
import { GroupedList, ListRow } from '@edforge/ui'
import type { ChildProfile } from '../../../hooks/useParentChildren'
import { useParentPortal } from '../ParentPortalLayout'

export function LeaveTodayRows({ kids }: { kids: ChildProfile[] }) {
  const { t } = useTranslation('portal')
  const navigate = useNavigate()
  const { setActiveChildId } = useParentPortal()
  const on = useFeature('acadStudentLeave')
  if (!on || kids.length === 0) return null
  return (
    <GroupedList aria-label={t('leave.askTitle')}>
      {kids.map((k) => (
        <ListRow
          key={k.studentId}
          icon={CalendarDays}
          title={t('leave.todayRow', { name: k.firstName })}
          subtitle={t('leave.todayRowSub')}
          onPress={() => {
            setActiveChildId(k.studentId)
            void navigate({ to: '/parent-portal/leave' })
          }}
        />
      ))}
    </GroupedList>
  )
}
