/**
 * Today on the locked v2 design (place `today`, /home). The shell renders this
 * page for the personas in `roles.ts` when the v2 switch is on (dock lane, G-2);
 * every other persona keeps the live page.
 */
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { phonePersona } from '../../../lib/phone-persona'
import { LeaderPage, type PlaceHref } from './LeaderPage'

// Until the places contract gives each place its URL (asked of the dock lane).
const href: PlaceHref = (to) => `/${to}`

export default function TodayV2() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = phonePersona(user, schoolId)
  if (!schoolId) return null
  if (persona === 'admin' || persona === 'principal' || persona === 'vp') {
    return <LeaderPage persona={persona === 'vp' ? 'vice-principal' : persona} schoolId={schoolId} href={href} />
  }
  return null
}
