/**
 * The new frame gives office staff no sidebar or dock place for students or
 * classes (their places follow the design's), so their Today carries the way
 * in. Only what their permissions open is listed.
 */
import { useNavigate } from '@tanstack/react-router'
import { GraduationCap, Presentation } from 'lucide-react'
import { usePermissionCheck } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { GroupedList, ListRow } from '@edforge/ui'
import { useAuthStore } from '../../stores/auth.store'
import { v2FrameOn, v2Role } from '../../config/nav-v2'

const WAYS = [
  { key: 'students', href: '/academics/students', icon: GraduationCap, resource: 'students' },
  // The Classes list reads the courses, so it lets in whoever may view them.
  { key: 'classes', href: '/academics/classrooms', icon: Presentation, resource: 'courses' },
] as const

export function OfficeWays({ schoolId, className }: { schoolId: string; className?: string }) {
  const { t } = useTranslation('dashboard')
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const check = usePermissionCheck()
  if (!v2FrameOn() || v2Role(user, schoolId) !== 'staff') return null
  const ways = WAYS.filter((w) => check({ action: 'view', resource: w.resource, schoolId }))
  if (ways.length === 0) return null
  return (
    <div className={className}>
      <GroupedList aria-label={t('todayPage.ways.label')}>
        {ways.map((w) => (
          <ListRow key={w.key} icon={w.icon} title={t(`todayPage.ways.${w.key}`)} href={w.href} onPress={() => void navigate({ to: w.href as never })} />
        ))}
      </GroupedList>
    </div>
  )
}
