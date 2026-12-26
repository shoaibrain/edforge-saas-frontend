/**
 * The night alert above a warden's Today, and a leader's where the v2 page isn't
 * drawn (LeaderPage shows the same card itself).
 */
import { useAssigned } from '../../config/place-assignments'
import { v2FrameOn, v2Role } from '../../config/nav-v2'
import { v2PageFor } from '../../config/nav-v2-pages'
import { useSchoolToday } from '@edforge/date-utils'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'
import { useNightCheck } from '../../pages/v2/today/useNightCheck'
import { NightCard } from './NightCard'

const READERS = ['admin', 'principal', 'vice-principal']

export default function MissingBoarders() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const assigned = useAssigned()
  const warden = assigned.schoolId === schoolId && assigned.held.includes('warden')
  const role = v2Role(user, schoolId)
  const leader = !!role && READERS.includes(role)
  if (!schoolId || !(warden || leader)) return null
  if (leader && v2FrameOn() && v2PageFor('today', role)) return null
  return <Missing schoolId={schoolId} />
}

function Missing({ schoolId }: { schoolId: string }) {
  const night = useNightCheck(schoolId, useSchoolToday(), { canRead: true })
  return <NightCard night={night} className="px-4 pb-3 pt-3 md:px-6" />
}
